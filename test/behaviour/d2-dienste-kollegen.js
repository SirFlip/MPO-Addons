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
    // failing: Einheit -> Abfrage scheitert (Zahl: so viele Male, true: immer); failing.me, failing.shifts ebenso
    const b = { data, shiftCalls: 0, meCalls: 0, staffingCalls: [], active: 0, maxActive: 0, failing: {} };
    const fails = (key) => {
      const f = b.failing[key];
      if (typeof f === 'number') { if (f > 0) b.failing[key] = f - 1; return f > 0; }
      return !!f;
    };
    b.answer = async (url) => {
      url = String(url);
      const unit = /\/rpt\/api\/normunitofevent\/parent\/([^/?]+)$/.exec(url);
      if (/\/rpt\/api\/me$/.test(url)) {
        b.meCalls++;
        if (fails('me')) throw new Error('HTTP 401');
        return b.data.me;
      }
      if (/\/api\/eventday\/ids\/invisible$/.test(url)) return b.data.invisible;
      if (/\/api\/shift\/(self|employee\/[^/?]+)\?/.test(url)) {
        b.shiftCalls++;
        if (b.shiftDelay) await wait(b.shiftDelay);
        if (b.failing.shifts) throw new Error('HTTP 500');
        return b.data.shifts;
      }
      if (/\/api\/normunitofevent\/ids\/?$/.test(url)) {
        if (fails('ids')) throw new Error('HTTP 500');
        return b.data.parents;
      }
      if (unit) {
        b.staffingCalls.push(unit[1]);
        b.maxActive = Math.max(b.maxActive, ++b.active);
        await wait(delay || 15);
        b.active--;
        if (fails(unit[1])) throw new Error('HTTP 500');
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
  // Das Portal lädt die Dienste und gleich danach die Eltern-Einheiten: Meine Dienste über fetch, MA-Dienste über
  // XMLHttpRequest. Meine Dienste fragt vorher die Rechte (rpt/api/me) und danach die nicht sichtbaren Eventtage ab;
  // MA-Dienste fragt die Rechte nur beim Start der App ab, also vor dem Script (das fragt sie darum selbst ab).
  const portalLoads = async (how) => {
    if (how === 'xhr') {
      [['GET', '/rpt/api/shift/employee/e-tina?from=2026-11-01&to=2026-11-30'], ['POST', '/rpt/api/normunitofevent/ids/']].forEach((r) => {
        const x = new w.XMLHttpRequest(); x.open(r[0], r[1]); x.send(r[0] === 'POST' ? '[]' : null);
      });
    } else {
      await w.fetch('/rpt/api/me');
      await w.fetch('/rpt/api/shift/self?from=2026-11-01&to=2026-11-30');
      await w.fetch('/rpt/api/normunitofevent/ids', { method: 'POST', body: '[]' });
      await w.fetch('/rpt/api/eventday/ids/invisible', { method: 'POST', body: '[]' });
    }
    await wait(30);
  };
  const ko = () => w.document.querySelector('#mpo-addons-ko');
  const koTitle = () => ko().querySelector('.p-panel-header > span').textContent;
  const koOpen = () => ko().querySelector('.p-panel-toggle-button').getAttribute('aria-expanded') === 'true' && !ko().querySelector('.mpo-addons-ko-content').hidden;
  const koRun = () => ko().querySelector('button.mpo-addons-ko-run');
  const koProgress = () => ko().querySelector('.mpo-addons-ko-progress').textContent;
  // Zeilen der Kolleg*innen (ohne „Weitere“) als „Name | DNr. | Dienste | Stunden“; Einheiten und Farben eigens
  const COLS = ['name', 'numbers', 'duties', 'hours'];
  const koPeople = () => [...ko().querySelectorAll('.mpo-addons-ko-table tbody tr.mpo-addons-ko-person')];
  const koRows = () => koPeople().map((tr) => COLS.map((c) => tr.querySelector('.mpo-addons-ko-' + c).textContent).join(' | '));
  const koUnits = () => koPeople().map((tr) => tr.querySelector('.mpo-addons-ko-units').textContent.replace(/\u00a0/g, ' '));
  // Farbe je Zeile: 1 bis 6 oder „rest“ (grau). Die Klasse an der Zeile setzt die Farbe, das Farbquadrat darin nimmt sie.
  const colorOf = (tr) => { const m = /mpo-addons-ko-color-(\w+)/.exec(tr.className); return m && tr.querySelector('td:first-child .mpo-addons-ko-swatch') ? m[1] : '?'; };
  const koColors = () => koPeople().map(colorOf).join(' ');
  const koMoreRow = () => ko().querySelector('.mpo-addons-ko-table tbody tr.mpo-addons-ko-more');
  const koMore = () => { const tr = koMoreRow(); return tr ? [...tr.children].map((td) => td.textContent).join(' | ') : null; };
  const koText = () => ko().querySelector('.mpo-addons-ko-body').textContent;
  const koFailed = () => ko().querySelector('.mpo-addons-ko-failed');
  const koLocked = () => ko().querySelector('.mpo-addons-ko-locked');
  const koError = () => ko().querySelector('.mpo-addons-ko-error');
  const ALL = ['Muster, Max | 2001, 2002 | 3 | 30,00', 'Beispiel, Bernd | 4001 | 2 | 12,00', 'Probe, Paula | 3001 | 2 | 11,00', 'Demo<i>, Dora | 5001 | 1 | 12,00'].join('\n');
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
    koProgress() === '0 von 5' && !!ko().querySelector('.p-panel-header .mpo-addons-ko-progress') && koRun().textContent === 'Abbrechen');
  await wait(110); // die ersten vier sind nach 80 ms da, die fünfte nach 160 ms
  t('kollegen: Fortschritt zählt die abgefragten Einheiten', koProgress() === '4 von 5');
  await wait(150);
  t('kollegen: Tabelle Farbquadrat, Name, DNr., Einheiten, Dienste, Stunden', [...ko().querySelectorAll('.mpo-addons-ko-table thead th')].map((th) => th.textContent).join(' | ') === ' | Name | DNr. | Einheiten | Dienste | Stunden');
  // Max: u-1 12 h, u-2 6 h bis zur Ablöse, u-5 12 h. Bernd: in u-2 vor Dienstbeginn abgelöst (zählt nicht), in u-4 zwei
  // Dienste zu je 6 h. Paula: u-2 6 h ab der Ablöse, u-3 zwei Einteilungen 08:00–12:30 und 12:00–13:00, vereinigt 5 h.
  t('kollegen: gemeinsame Dienste und Stunden, sortiert nach Diensten, bei Gleichstand nach Stunden', koRows().join('\n') ===
    ['Muster, Max | 2001, 2002 | 3 | 30,00', 'Beispiel, Bernd | 4001 | 2 | 12,00', 'Probe, Paula | 3001 | 2 | 11,00', 'Demo<i>, Dora | 5001 | 1 | 12,00'].join('\n'));
  t('kollegen: bei vier Kolleg*innen alle farbig, keine Zeile „Weitere“', koColors() === '1 2 3 4' && koMore() === null);
  t('kollegen: die angezeigte Person, unbesetzte Personalpositionen und Material tauchen nicht auf', koRows().length === 4 && !/Tina|Test|Testwagen|Testfahrzeug|null|undefined/.test(koRows().join()));
  t('kollegen: Namen stehen als Text da, nicht als HTML', !ko().querySelector('.mpo-addons-ko-table i') && ko().querySelector('.mpo-addons-ko-table tbody tr:last-child .mpo-addons-ko-name').textContent === 'Demo<i>, Dora');
  t('kollegen: je Einheit eine Abfrage, Zeilen ohne Eltern-Einheit und Dienste ohne Personalposition übersprungen',
    be.staffingCalls.slice().sort().join() === 'u-1,u-2,u-3,u-4,u-5');
  t('kollegen: nie mehr als vier Abfragen gleichzeitig', be.maxActive === 4);
  t('kollegen: die Dienste fragt das Modul nicht selbst ab', be.shiftCalls === 1);
  t('kollegen: nach dem Laden kein Fortschritt mehr, „Berechnen“ wieder bedienbar', koProgress() === '' && !koRun().disabled && koRun().textContent === 'Berechnen');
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

  // Die Dienste kommen erst nach Ablauf der Wartezeit, und die Eltern-Einheiten scheitern: das Warten endet trotzdem
  be = dutyBackend(pages.duties());
  be.shiftDelay = 120;
  be.failing.ids = true;
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, (win) => {
    be.xhr(win);
    const timeout = win.setTimeout;
    win.setTimeout = (fn, ms) => timeout(fn, ms >= 1000 ? ms / 100 : ms);
  });
  await wait(50);
  w.document.querySelector('.pi-refresh').closest('button').addEventListener('click', () => { portalLoads('xhr'); });
  click(koRun());
  await wait(400);
  t('kollegen: kommen Dienste spät und fehlen die Eltern-Einheiten, bleibt „Berechnen“ nicht gesperrt', be.shiftCalls === 1 && !koRun().disabled &&
    !/werden geladen/.test(koText()) && be.staffingCalls.length === 0);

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

  // Fehler: ein einmaliger fällt nicht auf, ein bleibender führt zur Übersicht ohne diesen Dienst und einem Hinweis
  be = dutyBackend(pages.duties());
  be.failing['u-1'] = 1;   // scheitert einmal
  be.failing['u-4'] = true; // scheitert immer; u-4 trägt zwei Dienste der Testperson
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  const count = (id) => be.staffingCalls.filter((u) => u === id).length;
  t('fehler: eine gescheiterte Abfrage wird genau einmal wiederholt', count('u-1') === 2 && count('u-4') === 2 && be.staffingCalls.length === 7);
  t('fehler: ein einmaliger Fehler fällt nicht auf', koRows()[0] === 'Muster, Max | 2001, 2002 | 3 | 30,00');
  t('fehler: bleibt eine Abfrage fehlerhaft, rechnet die Übersicht ohne ihre Dienste', koRows().join('\n') ===
    ['Muster, Max | 2001, 2002 | 3 | 30,00', 'Probe, Paula | 3001 | 2 | 11,00', 'Demo<i>, Dora | 5001 | 1 | 12,00'].join('\n'));
  t('fehler: Hinweis mit der Zahl der Dienste und „Erneut versuchen“, über der Tabelle', !!koFailed() && ko().querySelector('.mpo-addons-ko-body').firstElementChild === koFailed() && /^2 Dienste konnten nicht geladen werden/.test(koFailed().textContent) &&
    !!koFailed().querySelector('button') && koFailed().querySelector('button').textContent === 'Erneut versuchen');
  be.failing = {};
  click(koFailed().querySelector('button'));
  await wait(150);
  t('fehler: „Erneut versuchen“ fragt nur die gescheiterte Einheit ab', be.staffingCalls.length === 8 && be.staffingCalls[7] === 'u-4');
  t('fehler: gelingt es, verschwindet der Hinweis und die Übersicht ist vollständig', !koFailed() && koRows().join('\n') === ALL);

  // „Berechnen“ fragt ebenfalls genau die gescheiterten Dienste noch einmal ab
  be = dutyBackend(pages.duties());
  be.failing['u-3'] = true;
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('fehler: ein Dienst gescheitert, Einzahl im Hinweis', !!koFailed() && /^1 Dienst konnte nicht geladen werden/.test(koFailed().textContent) && koRows().length === 4);
  be.failing = {};
  click(koRun());
  await wait(150);
  t('fehler: „Berechnen“ fragt nur die gescheiterte Einheit ab', be.staffingCalls.length === 7 && be.staffingCalls[6] === 'u-3' && !koFailed() && koRows().join('\n') === ALL);

  // Alle Abfragen scheitern (etwa bei abgelaufener Sitzung): nur eine Fehlermeldung, keine leere Übersicht
  be = dutyBackend(pages.duties());
  ['u-1', 'u-2', 'u-3', 'u-4', 'u-5'].forEach((u) => { be.failing[u] = true; });
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('fehler: schlagen alle fehl, steht nur die Fehlermeldung da', !!koError() && !ko().querySelector('.mpo-addons-ko-table') && !koFailed() && !koLocked() &&
    ko().querySelectorAll('.mpo-addons-ko-body > *').length === 1 && !/niemand/.test(koText()) && be.staffingCalls.length === 10);
  be.failing = {};
  click(koError().querySelector('button'));
  await wait(150);
  t('fehler: „Erneut versuchen“ in der Fehlermeldung holt alles nach', !koError() && koRows().join('\n') === ALL && be.staffingCalls.length === 15);

  // Abbruch während einer Abfrage, die scheitert: keine Wiederholung mehr, der Dienst gilt als nicht geladen
  be = dutyBackend(pages.duties(), 60);
  ['u-1', 'u-2', 'u-3', 'u-4'].forEach((u) => { be.failing[u] = true; });
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(10);
  click(koRun());
  await wait(200);
  t('fehler: nach „Abbrechen“ keine Wiederholung', be.staffingCalls.length === 4 && !koFailed() && /fehlen Besetzungen/.test(koText()));
  // gescheiterte und nie abgefragte Einheiten zugleich: beide Hinweise
  be = dutyBackend(pages.duties());
  be.failing['u-1'] = true;
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  be.data = pages.duties(true); // größerer Zeitraum, u-6 kommt dazu
  await portalLoads();
  t('fehler: gescheiterte und fehlende Einheiten zugleich: Fehlerhinweis und „Nachladen“', !!koFailed() && /^1 Dienst konnte/.test(koFailed().textContent) &&
    /fehlen Besetzungen \(1 Einheit\)/.test(koText()) && koRows().length === 0);

  // ---- Nicht einsehbare Dienste: was das Portal auf der Seite nicht aufklappen lässt, fragt das Modul nicht ab ----
  const role = (name, permissions) => ({ divisionId: 'dv-' + name, name, permissions });
  const locked = () => koLocked() && koLocked().textContent;
  // Meine Dienste: Zeile ohne Eltern-Einheit und Eventtag, den das Portal als nicht sichtbar führt
  be = dutyBackend(pages.duties());
  be.data.invisible = ['d-u-3'];
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('einsehbar: Meine Dienste, nicht sichtbarer Eventtag und Zeile ohne Eltern-Einheit werden nicht abgefragt',
    be.staffingCalls.slice().sort().join() === 'u-1,u-2,u-4,u-5');
  t('einsehbar: ihre Zahl steht als Hinweis unter der Übersicht', locked() === '2 Dienste ohne einsehbare Besetzung nicht berücksichtigt (05.11., 06.11.).' &&
    ko().querySelector('.mpo-addons-ko-body').lastElementChild === koLocked() && !!ko().querySelector('.mpo-addons-ko-table'));
  t('einsehbar: die Übersicht rechnet ohne sie', koRows().join('\n') === ['Muster, Max | 2001, 2002 | 3 | 30,00', 'Beispiel, Bernd | 4001 | 2 | 12,00',
    'Demo<i>, Dora | 5001 | 1 | 12,00', 'Probe, Paula | 3001 | 1 | 6,00'].join('\n'));
  t('einsehbar: Meine Dienste liest die Rechte mit, statt sie abzufragen', be.meCalls === 1);
  t('einsehbar: Dienste ohne Personalposition zählen nicht in den Hinweis', !/3 Dienste/.test(locked()));

  // Meine Dienste: Rechte wie das Portal dort: irgendeine Rolle an einem Dienstplan, dessen Name so beginnt
  be = dutyBackend(pages.duties());
  be.data.me.divisionRoles = [role('TESTDIENSTPLAN B', ['00_LESEN'])];
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('einsehbar: Meine Dienste, Leserecht genügt, Name vorne gleich, Groß- und Kleinschreibung egal', be.staffingCalls.length === 5 && locked() === '1 Dienst ohne einsehbare Besetzung nicht berücksichtigt (06.11.).');
  be = dutyBackend(pages.duties());
  be.data.me.divisionRoles = [role('Testdienstplan', ['00_LESEN'])];
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('einsehbar: Meine Dienste, ohne Rolle am Dienstplan gesperrt', be.staffingCalls.slice().sort().join() === 'u-1,u-2,u-3,u-4' &&
    locked() === '2 Dienste ohne einsehbare Besetzung nicht berücksichtigt (06.11., 09.11.).');

  // Meine Dienste: Antwort zu den Eventtagen nicht mitgelesen: lieber nichts abfragen
  be = dutyBackend(pages.duties());
  be.data.invisible = null;
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('einsehbar: ohne Antwort zu den Eventtagen gelten alle als nicht einsehbar, nur der Hinweis steht da', be.staffingCalls.length === 0 &&
    locked() === '7 Dienste ohne einsehbare Besetzung nicht berücksichtigt (02.11., 03.11., 05.11., 06.11., 08.11., 09.11.).' && ko().querySelectorAll('.mpo-addons-ko-body > *').length === 1);
  t('einsehbar: im Hinweis die Tage der Dienste, jeder einmal (zwei Dienste am 08.11.), ohne Jahr in einem Jahr',
    /\(02\.11\., 03\.11\., 05\.11\., 06\.11\., 08\.11\., 09\.11\.\)\.$/.test(locked()));
  // Jahreswechsel: ein Dienst liegt im Vorjahr und steht in der Antwort zuletzt
  be = dutyBackend(pages.duties());
  be.data.invisible = null;
  be.data.shifts[7].startTime = '2025-12-30T08:00:00+01:00';
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('einsehbar: Tage aufsteigend sortiert, über einen Jahreswechsel mit Jahr', locked() ===
    '7 Dienste ohne einsehbare Besetzung nicht berücksichtigt (30.12.2025, 02.11.2026, 03.11.2026, 05.11.2026, 06.11.2026, 08.11.2026).');

  // Meine Dienste: Rechte nicht mitgelesen (die Seite fragte sie vor dem Script ab): einmal selbst abfragen
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await w.fetch('/rpt/api/shift/self?from=2026-11-01&to=2026-11-30');
  await w.fetch('/rpt/api/normunitofevent/ids', { method: 'POST', body: '[]' });
  await w.fetch('/rpt/api/eventday/ids/invisible', { method: 'POST', body: '[]' });
  await wait(30);
  click(koRun());
  await wait(150);
  t('einsehbar: Meine Dienste ohne mitgelesene Rechte fragt sie einmal selbst ab', be.meCalls === 1 && be.staffingCalls.length === 5 && koRows().join('\n') === ALL);

  // MA-Dienste: Rechte lädt das Portal nur beim Start, „Berechnen“ fragt sie einmal selbst ab
  be = dutyBackend(pages.duties());
  be.data.me.divisionRoles = [role('Testdienstplan', ['00_LESEN']), role('Testdienstplan B', ['00_LESEN', '01_DISPONIEREN'])];
  be.data.invisible = ['d-u-5']; // gilt nur in Meine Dienste
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await portalLoads('xhr');
  pages.pager(w.document, 8, 8);
  await wait(30);
  t('einsehbar: MA-Dienste, ohne Klick keine Abfrage der Rechte', be.meCalls === 0);
  click(koRun());
  await wait(150);
  t('einsehbar: MA-Dienste, „Berechnen“ fragt die Rechte einmal ab', be.meCalls === 1);
  t('einsehbar: MA-Dienste, Dienstplan mit nur Leserecht wird nicht abgefragt', be.staffingCalls.join() === 'u-5' &&
    koRows().join('\n') === ['Demo<i>, Dora | 5001 | 1 | 12,00', 'Muster, Max | 2001 | 1 | 12,00'].join('\n'));
  t('einsehbar: MA-Dienste, Hinweis zählt Leserecht und ohne Eltern-Einheit', locked() === '6 Dienste ohne einsehbare Besetzung nicht berücksichtigt (02.11., 03.11., 05.11., 06.11., 08.11.).');
  click(koRun());
  await wait(100);
  t('einsehbar: MA-Dienste, die Rechte werden nicht noch einmal abgefragt', be.meCalls === 1 && be.staffingCalls.length === 1);

  // MA-Dienste: Name des Dienstplans gleich bis auf Groß- und Kleinschreibung; ADMIN darf alles
  be = dutyBackend(pages.duties());
  be.data.me.divisionRoles = [role('testdienstplan', ['01_DISPONIEREN'])];
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await portalLoads('xhr');
  click(koRun());
  await wait(150);
  t('einsehbar: MA-Dienste, Name ohne Rücksicht auf Groß- und Kleinschreibung, aber ganz gleich', be.staffingCalls.slice().sort().join() === 'u-1,u-2,u-3,u-4' &&
    locked() === '2 Dienste ohne einsehbare Besetzung nicht berücksichtigt (06.11., 09.11.).');
  be = dutyBackend(pages.duties());
  be.data.me.divisionRoles = [role('Anderer Testdienstplan', ['ADMIN'])];
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await portalLoads('xhr');
  click(koRun());
  await wait(150);
  t('einsehbar: MA-Dienste, mit ADMIN-Recht ist alles mit Eltern-Einheit einsehbar', be.staffingCalls.length === 5 && koRows().join('\n') === ALL &&
    locked() === '1 Dienst ohne einsehbare Besetzung nicht berücksichtigt (06.11.).');

  // MA-Dienste: Rechte mitgelesen, wenn das Script vor dem Start der App lief
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  const x = new w.XMLHttpRequest(); x.open('GET', '/rpt/api/me'); x.send(null);
  await portalLoads('xhr');
  click(koRun());
  await wait(150);
  t('einsehbar: MA-Dienste, mitgelesene Rechte genügen', be.meCalls === 1 && be.staffingCalls.length === 5);

  // MA-Dienste: Abfrage der Rechte scheitert: alle Dienstpläne gelten als nicht einsehbar
  be = dutyBackend(pages.duties());
  be.failing.me = true;
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await portalLoads('xhr');
  click(koRun());
  await wait(150);
  t('einsehbar: scheitert die Abfrage der Rechte, wird keine Besetzung abgefragt', be.meCalls === 1 && be.staffingCalls.length === 0 &&
    locked() === '7 Dienste ohne einsehbare Besetzung nicht berücksichtigt (02.11., 03.11., 05.11., 06.11., 08.11., 09.11.).' && !koRun().disabled);

  // Beide Hinweise zugleich: gescheiterte und nicht einsehbare Dienste stehen getrennt
  be = dutyBackend(pages.duties());
  be.failing['u-2'] = true;
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('einsehbar: Hinweis zu gescheiterten und zu nicht einsehbaren Diensten getrennt, zugleich', !!koFailed() && !!koLocked() && koFailed() !== koLocked() &&
    /^1 Dienst konnte nicht geladen werden/.test(koFailed().textContent) && locked() === '1 Dienst ohne einsehbare Besetzung nicht berücksichtigt (06.11.).' && koRows().length > 0);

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

  // ---- #4: Die Übersicht folgt den Filtern des Portals und der Blätterleiste ------------------------------------
  // Bedienung eines Filters wie im Portal: Auswahlliste öffnen (nur dann stehen die Werte im DOM), Werte wählen, wobei
  // das Portal sofort filtert und die Blätterleiste setzt, dann die Liste schließen. pager: [X, Y] nach dem Filtern.
  const chosen = {};
  const OPTIONS = {
    Dienstplan: ['Testdienstplan', 'Testdienstplan B'], 'Dienst-Nr.': ['1000', '1001'], Bereitschaft: ['nein', 'ja'],
    'Event-Name': ['Testevent', 'Testevent B '], Normeinheit: ['Testeinheit u-1', 'Testeinheit u-2', 'Testeinheit u-3', 'Testeinheit u-4', 'Testeinheit u-5'],
    Funktion: ['Testfunktion', 'Testfunktion B'], 'Pflicht/Optional': ['P', 'O'] /* so beschriftet das Portal */, Startort: ['Testwache', 'Testwache B']
  };
  function showPicked(box, picked) {
    const label = box.querySelector('.p-multiselect-label');
    label.classList.toggle('p-multiselect-label-empty', !picked.length);
    label.textContent = !picked.length ? 'empty' : picked.length === 1 ? picked[0] : picked.length + ' Einträge ausgewählt';
  }
  async function pick(name, picked, pager) {
    const box = pages.filterBox(w.document, name), overlay = box.querySelector('p-overlay');
    const before = chosen[name] || [];
    overlay.innerHTML = '<div class="p-overlay"><ul>' + OPTIONS[name].map((o) =>
      '<li role="option" aria-selected="' + (before.indexOf(o) >= 0) + '"><p-checkbox></p-checkbox><span>' + o + '</span></li>').join('') + '</ul></div>';
    await wait(10);
    [...overlay.querySelectorAll('li')].forEach((li) => li.setAttribute('aria-selected', String(picked.indexOf(li.textContent) >= 0)));
    showPicked(box, picked);
    pages.pager(w.document, pager[0], pager[1]);
    chosen[name] = picked;
    await wait(10);
    overlay.innerHTML = '';
    await wait(40);
  }
  // „Filter leeren“ bzw. neu geladene Dienste im RPT: alle Felder leer
  async function clearFilters(pager) {
    Object.keys(OPTIONS).forEach((name) => { showPicked(pages.filterBox(w.document, name), []); delete chosen[name]; });
    pages.pager(w.document, pager[0], pager[1]);
    await wait(40);
  }

  // Meine Dienste: 8 Dienste geladen, das Portal führt 7 (der beendete Dienst ohne Personalposition fällt weg)
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  pages.pager(w.document, 7, 7);
  click(koRun());
  await wait(120);
  t('filter: ohne Filter Übersicht über alle Dienste, Selbstprüfung bestanden (beendeter Dienst ohne Personalposition zählt in Meine Dienste nicht)',
    koRows().join('\n') === ALL && be.staffingCalls.length === 5);

  await pick('Dienstplan', ['Testdienstplan B'], [1, 7]);
  t('filter: Dienstplan', koRows().join('\n') === ['Demo<i>, Dora | 5001 | 1 | 12,00', 'Muster, Max | 2001 | 1 | 12,00'].join('\n'));
  await pick('Dienstplan', ['Testdienstplan', 'Testdienstplan B'], [7, 7]);
  t('filter: zwei Werte in einem Filter („2 Einträge ausgewählt“)', koRows().join('\n') === ALL);
  await pick('Dienstplan', [], [7, 7]);
  await pick('Dienst-Nr.', ['1001'], [1, 7]);
  t('filter: Dienst-Nr. (Feld des Dienstes)', koRows().join('\n') === 'Probe, Paula | 3001 | 1 | 5,00');
  await pick('Dienst-Nr.', [], [7, 7]);
  await pick('Event-Name', ['Testevent B '], [1, 7]);
  t('filter: Event-Name (Leerzeichen am Ende des Namens zählen nicht)', koRows().join('\n') === ['Muster, Max | 2002 | 1 | 6,00', 'Probe, Paula | 3001 | 1 | 6,00'].join('\n'));
  await pick('Event-Name', [], [7, 7]);
  await pick('Normeinheit', ['Testeinheit u-1'], [1, 7]);
  t('filter: Normeinheit (Name der Eltern-Einheit)', koRows().join('\n') === 'Muster, Max | 2001 | 1 | 12,00');
  await pick('Normeinheit', [], [7, 7]);
  await pick('Startort', ['Testwache B'], [1, 7]);
  t('filter: Startort', koRows().join('\n') === 'Muster, Max | 2001 | 1 | 12,00');
  await pick('Startort', [], [7, 7]);
  await pick('Funktion', ['Testfunktion B'], [2, 7]);
  t('filter: Funktion', koRows().join('\n') === 'Beispiel, Bernd | 4001 | 2 | 12,00');
  await pick('Pflicht/Optional', ['O'], [2, 7]);
  t('filter: mehrere Filter zugleich (Funktion und Pflicht/Optional)', koRows().join('\n') === 'Beispiel, Bernd | 4001 | 2 | 12,00');
  await pick('Pflicht/Optional', ['P'], [0, 7]);
  t('filter: bleibt kein Dienst übrig, steht ein Hinweis statt einer Tabelle', koRows().length === 0 && /niemand/.test(koText()));
  await clearFilters([7, 7]);
  await pick('Pflicht/Optional', ['O'], [2, 7]);
  t('filter: Pflicht/Optional', koRows().join('\n') === 'Beispiel, Bernd | 4001 | 2 | 12,00');
  await pick('Pflicht/Optional', [], [7, 7]);
  await pick('Bereitschaft', ['ja'], [0, 7]);
  t('filter: Bereitschaft (Feld des Dienstes)', koRows().length === 0 && /niemand/.test(koText()));
  await pick('Bereitschaft', ['nein'], [7, 7]);
  t('filter: Bereitschaft „nein“ lässt alle Dienste mit Personalposition', koRows().join('\n') === ALL);
  t('filter: keine Filteränderung hat eine Abfrage ausgelöst', be.staffingCalls.length === 5 && be.shiftCalls === 1);

  // Selbstprüfung: zeigt das Portal eine andere Zahl, gibt es keine Übersicht
  await pick('Bereitschaft', [], [6, 7]);
  t('filter: passt die Zahl der Dienste nicht zur Blätterleiste, steht ein Hinweis statt der Übersicht', koRows().length === 0 && /passt nicht/.test(koText()));
  pages.pager(w.document, 7, 8);
  await wait(40);
  t('filter: ebenso, wenn die Gesamtzahl nicht passt', koRows().length === 0 && /passt nicht/.test(koText()));
  pages.pager(w.document, 7, 7);
  await wait(40);
  t('filter: stimmt die Zahl wieder, ist die Übersicht zurück', koRows().join('\n') === ALL);
  // Blätterleiste da, aber nicht lesbar (anderer Text): keine Übersicht ohne Selbstprüfung
  w.document.querySelector('p-paginator .p-paginator-current').textContent = 'Seite 1';
  await wait(40);
  t('filter: Blätterleiste nicht lesbar: Hinweis statt Übersicht', koRows().length === 0 && /Blätterleiste/.test(koText()));
  pages.pager(w.document, 7, 7);
  await wait(40);
  // ein Filter, dessen Auswahl das Modul nicht gesehen hat: lieber kein Ergebnis als ein falsches
  showPicked(pages.filterBox(w.document, 'Startort'), ['Testwache', 'Testwache B']);
  await wait(40);
  t('filter: unbekannte Auswahl in einem Filter: Hinweis statt Übersicht', koRows().length === 0 && /Filter/.test(koText()) && be.staffingCalls.length === 5);
  showPicked(pages.filterBox(w.document, 'Startort'), []);
  await wait(40);
  t('filter: Feld wieder leer, Übersicht zurück', koRows().join('\n') === ALL);

  // Mehrere Personalpositionen in einem Dienst zählen als ein Dienst; ein künftiger Dienst ohne Personalposition zählt
  be.data = pages.duties();
  be.data.shifts.push({ id: 's-mehr', startTime: '2026-11-12T07:00:00+01:00', endTime: '2026-11-12T19:00:00+01:00', standby: false, employmentNumber: 1000,
    employeeName: 'Test, Tina', info: '', normUnitsOfEvent: ['u-1', 'u-5'].map((unit, i) => {
      const p = JSON.parse(JSON.stringify(be.data.shifts[0].normUnitsOfEvent[0])); // zwölf Stunden ohne Kolleg*innen
      p.id = 'p-mehr-' + i; p.parentId = unit;
      p.startTime = p.shiftAssignment.shiftStartTime = '2026-11-12T07:00:00+01:00';
      p.endTime = p.shiftAssignment.shiftEndTime = '2026-11-12T19:00:00+01:00';
      return p;
    }) });
  be.data.shifts.push({ id: 's-spaeter', startTime: '2099-01-01T07:00:00+01:00', endTime: '2099-01-01T19:00:00+01:00', standby: false, employmentNumber: 1000,
    employeeName: 'Test, Tina', info: '', normUnitsOfEvent: [] });
  await portalLoads();
  pages.pager(w.document, 9, 9);
  await wait(40);
  t('filter: Selbstprüfung zählt Dienste, nicht Zeilen; ein noch nicht beendeter Dienst ohne Personalposition zählt mit', koRows().join('\n') === ALL &&
    be.staffingCalls.length === 5);

  // Meine Dienste behält die Filter, wenn sich der Zeitraum ändert: die Übersicht folgt den neuen Diensten
  await pick('Dienstplan', ['Testdienstplan B'], [1, 9]);
  be.data = pages.duties(true); // ein Dienst mehr (u-6, anderer Dienstplan)
  await portalLoads();
  pages.pager(w.document, 1, 8);
  await wait(40);
  t('filter: Meine Dienste, anderer Zeitraum mit gesetztem Filter: Übersicht über die neuen gefilterten Dienste, ohne Abfrage',
    koRows().join('\n') === ['Demo<i>, Dora | 5001 | 1 | 12,00', 'Muster, Max | 2001 | 1 | 12,00'].join('\n') && be.staffingCalls.length === 5);
  await pick('Dienstplan', [], [8, 8]);
  t('filter: Filter geleert, für u-6 fehlt die Besetzung: Hinweis statt alter Zahlen', koRows().length === 0 && /fehlen Besetzungen/.test(koText()));

  // Besetzungen fehlen für die gefilterten Dienste: Hinweis mit Knopf, der nur das Fehlende abfragt
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  pages.pager(w.document, 7, 7);
  await pick('Dienstplan', ['Testdienstplan B'], [1, 7]);
  click(koRun());
  await wait(120);
  t('filter: „Berechnen“ fragt nur die Einheiten der gefilterten Dienste ab', be.staffingCalls.join() === 'u-5' &&
    koRows().join('\n') === ['Demo<i>, Dora | 5001 | 1 | 12,00', 'Muster, Max | 2001 | 1 | 12,00'].join('\n'));
  await pick('Dienstplan', [], [7, 7]);
  const reloadButton = () => ko().querySelector('.mpo-addons-ko-body button');
  t('filter: Filter gelockert, Besetzungen fehlen: keine Übersicht, Hinweis mit Knopf, keine Abfrage', koRows().length === 0 &&
    /fehlen Besetzungen/.test(koText()) && !!reloadButton() && reloadButton().textContent === 'Nachladen' && be.staffingCalls.length === 1);
  click(reloadButton());
  await wait(120);
  t('filter: „Nachladen“ fragt nur die fehlenden Einheiten ab', be.staffingCalls.length === 5 && be.staffingCalls.slice(1).sort().join() === 'u-1,u-2,u-3,u-4' &&
    koRows().join('\n') === ALL);

  // MA-Dienste: 8 Dienste, das Portal lässt keinen weg; Filter wirken wie in Meine Dienste
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await portalLoads('xhr');
  pages.pager(w.document, 8, 8);
  click(koRun());
  await wait(120);
  t('filter: MA-Dienste zählt auch den beendeten Dienst ohne Personalposition', koRows().join('\n') === ALL);
  await pick('Bereitschaft', ['ja'], [1, 8]);
  t('filter: MA-Dienste, Bereitschaft „ja“ lässt nur den Dienst ohne Personalposition', koRows().length === 0 && /niemand/.test(koText()));
  await pick('Bereitschaft', ['nein'], [7, 8]);
  t('filter: MA-Dienste, Bereitschaft „nein“', koRows().join('\n') === ALL);
  await pick('Funktion', ['Testfunktion B'], [2, 8]);
  t('filter: MA-Dienste, Filter auf die Personalposition', koRows().join('\n') === 'Beispiel, Bernd | 4001 | 2 | 12,00');
  // andere Mitarbeiter*in bzw. anderer Zeitraum: das Portal lädt neu und leert die Filter
  be.data = pages.duties(true);
  await portalLoads('xhr');
  await clearFilters([9, 9]);
  t('filter: MA-Dienste, nach neuem Laden keine Zahlen aus alten Diensten', koRows().length === 0 && /fehlen Besetzungen/.test(koText()) && be.staffingCalls.length === 5);

  // ---- #5: Abbrechen, Fehler und nicht einsehbare Dienste ---------------------------------------------------------

  // Abbrechen: Während des Ladens wird „Berechnen“ zu „Abbrechen“; danach startet keine Abfrage mehr
  be = dutyBackend(pages.duties(), 80);
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(10);
  t('abbrechen: während des Ladens heißt der Knopf „Abbrechen“ und ist bedienbar', koRun().textContent === 'Abbrechen' && !koRun().disabled);
  click(koRun());
  await wait(10);
  t('abbrechen: danach wieder „Berechnen“, kein Fortschritt', koRun().textContent === 'Berechnen' && koProgress() === '');
  await wait(250);
  t('abbrechen: nach dem Abbruch startet keine weitere Abfrage', be.staffingCalls.length === 4);
  t('abbrechen: was fehlt, sagt der Hinweis mit „Nachladen“', koRows().length === 0 && /fehlen Besetzungen \(1 Einheit\)/.test(koText()) && !koRun().disabled &&
    ko().querySelector('.mpo-addons-ko-views').hidden);
  click(koRun());
  await wait(150);
  t('abbrechen: der nächste Anlauf fragt das schon Geholte nicht erneut ab', be.staffingCalls.length === 5 && be.staffingCalls.slice(0, 4).indexOf(be.staffingCalls[4]) < 0 &&
    koRows().join('\n') === ALL);

  // ---- #6: die häufigsten sechs, „Weitere“, Sortierung, Einheiten --------------------------------------------------
  const SORT_KEY = 'duties_colleagues_sort';
  const koHead = (label) => [...ko().querySelectorAll('.mpo-addons-ko-table thead th')].filter((th) => th.textContent === label)[0];
  const sortBy = (label) => click(koHead(label).querySelector('button'));
  const BY_SHIFTS = ['Fall, Fritz | 6001 | 4 | 8,00', 'Muster, Max | 2001, 2002 | 3 | 30,00', 'Beispiel, Bernd | 4001 | 2 | 12,00',
    'Probe, Paula | 3001 | 2 | 11,00', 'Jause, Jan | 7004 | 2 | 1,00', 'Demo<i>, Dora | 5001 | 1 | 12,00'];
  const REST_BY_SHIFTS = ['Gast, Gina | 7001 | 1 | 10,00', 'Halt, Hugo | 7002 | 1 | 3,00', 'Imbiss, Ida | 7003 | 1 | 2,00'];
  const BY_HOURS = ['Muster, Max | 2001, 2002 | 3 | 30,00', 'Beispiel, Bernd | 4001 | 2 | 12,00', 'Demo<i>, Dora | 5001 | 1 | 12,00',
    'Probe, Paula | 3001 | 2 | 11,00', 'Gast, Gina | 7001 | 1 | 10,00', 'Fall, Fritz | 6001 | 4 | 8,00'];
  const REST_BY_HOURS = ['Halt, Hugo | 7002 | 1 | 3,00', 'Imbiss, Ida | 7003 | 1 | 2,00', 'Jause, Jan | 7004 | 2 | 1,00'];
  const SIX = '1 2 3 4 5 6';

  // Meine Dienste mit neun Kolleg*innen
  be = dutyBackend(pages.duties(false, 5));
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('sechs: bei mehr als sechs Kolleg*innen sechs Zeilen, nach Diensten sortiert, bei Gleichstand nach Stunden', koRows().join('\n') === BY_SHIFTS.join('\n'));
  t('sechs: jede der sechs mit eigenem Farbquadrat nach ihrem Platz', koColors() === SIX);
  t('sechs: darunter „Weitere (3)“ mit grauem Quadrat und den Summen, DNr. und Einheiten leer', koMore() === ' | Weitere (3) |  |  | 3 | 15,00' &&
    colorOf(koMoreRow()) === 'rest' && koMoreRow().previousElementSibling === koPeople()[5] && !koMoreRow().nextElementSibling);
  t('sechs: „Weitere“ ist zugeklappt', koMoreRow().querySelector('button').getAttribute('aria-expanded') === 'false');
  t('einheiten: je Kolleg*in nach Häufigkeit, dann nach Name, mit Anzahl; gleichnamige Einheiten zusammen', koUnits().join('\n') === [
    'Test-RTW (3), Test-KTW (1)', 'Testeinheit u-1 (1), Testeinheit u-2 (1), Testeinheit u-5 (1)', 'Testeinheit u-4 (2)',
    'Testeinheit u-2 (1), Testeinheit u-3 (1)', 'Test-KTW (1), Test-RTW (1)', 'Testeinheit u-5 (1)'].join('\n'));
  const unitSum = (text) => text.split(', ').reduce((n, part) => n + +/\((\d+)\)$/.exec(part)[1], 0);
  t('einheiten: die Anzahlen ergeben je Kolleg*in die Zahl der Dienste', koPeople().every((tr) =>
    unitSum(tr.querySelector('.mpo-addons-ko-units').textContent.replace(/\u00a0/g, ' ')) === +tr.querySelector('.mpo-addons-ko-duties').textContent));

  click(koMoreRow().querySelector('button'));
  t('weitere: Ausklappen zeigt die übrigen in der Sortierung, unter „Weitere“, mit grauem Quadrat', koRows().join('\n') === BY_SHIFTS.concat(REST_BY_SHIFTS).join('\n') &&
    koColors() === SIX + ' rest rest rest' && koMoreRow().nextElementSibling === koPeople()[6] &&
    koMoreRow().querySelector('button').getAttribute('aria-expanded') === 'true');
  t('weitere: ausgeklappt bleibt die Zeile „Weitere“ mit ihren Summen', koMore() === ' | Weitere (3) |  |  | 3 | 15,00');
  t('weitere: die übrigen haben ihre Einheiten', koUnits().slice(6).join('\n') === ['Test-RTW (1)', 'Test-RTW (1)', 'Test-RTW (1)'].join('\n'));
  // das Portal zeichnet die Ansicht neu: ausgeklappt bleibt ausgeklappt
  pages.statsWrap(w.document).outerHTML = pages.dutyStats(POS, 'mpo');
  await wait(60);
  t('weitere: nach erneutem Rendern des Portals noch ausgeklappt', koRows().length === 9 && koMoreRow().querySelector('button').getAttribute('aria-expanded') === 'true');
  click(koMoreRow().querySelector('button'));
  t('weitere: Einklappen verbirgt sie wieder', koRows().join('\n') === BY_SHIFTS.join('\n') && koMore() === ' | Weitere (3) |  |  | 3 | 15,00');
  t('weitere: Klick auf die Zeile klappt nicht den Bereich zu', koOpen());

  t('sortierung: die Spalte, nach der sortiert ist, ist gekennzeichnet', koHead('Dienste').getAttribute('aria-sort') === 'descending' &&
    koHead('Stunden').getAttribute('aria-sort') === 'none');
  sortBy('Stunden');
  await wait(20);
  t('sortierung: Klick auf „Stunden“ sortiert nach Stunden, bei Gleichstand nach Diensten', koRows().join('\n') === BY_HOURS.join('\n') &&
    koHead('Stunden').getAttribute('aria-sort') === 'descending' && koHead('Dienste').getAttribute('aria-sort') === 'none');
  t('sortierung: Farben nach den neuen Plätzen, „Weitere“ mit den neuen übrigen', koColors() === SIX && koMore() === ' | Weitere (3) |  |  | 4 | 6,00');
  click(koMoreRow().querySelector('button'));
  t('sortierung: ausgeklappt die übrigen in der neuen Sortierung', koRows().slice(6).join('\n') === REST_BY_HOURS.join('\n'));
  t('sortierung: gemerkt, ohne Abfrage', store[SORT_KEY] === JSON.stringify('hours') && be.staffingCalls.length === 9);
  t('sortierung: kein Eintrag im Einstellungsdialog', !w.MPO.settings.fields().some((f) => f.key === SORT_KEY));

  // neu laden: die Sortierung ist wieder eingestellt, „Weitere“ wieder zugeklappt
  be = dutyBackend(pages.duties(false, 5));
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('sortierung: nach erneutem Laden der Seite wieder nach Stunden', koRows().join('\n') === BY_HOURS.join('\n') && koColors() === SIX &&
    koHead('Stunden').getAttribute('aria-sort') === 'descending');
  sortBy('Dienste');
  await wait(20);
  t('sortierung: Klick auf „Dienste“ sortiert wieder nach Diensten und merkt es', koRows().join('\n') === BY_SHIFTS.join('\n') && store[SORT_KEY] === JSON.stringify('duties'));
  sortBy('Dienste');
  await wait(20);
  t('sortierung: noch ein Klick auf dieselbe Spalte ändert nichts', koRows().join('\n') === BY_SHIFTS.join('\n'));

  // ein unbekannter gespeicherter Wert gilt als „nach Diensten“
  store[SORT_KEY] = JSON.stringify('irgendwas');
  be = dutyBackend(pages.duties(false, 5));
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await portalLoads('xhr');
  click(koRun());
  await wait(150);
  t('sortierung: unbekannter gespeicherter Wert: nach Diensten', koRows().join('\n') === BY_SHIFTS.join('\n'));
  t('sechs: MA-Dienste ebenso, sechs Zeilen und „Weitere (3)“', koColors() === SIX && koMore() === ' | Weitere (3) |  |  | 3 | 15,00');
  delete store[SORT_KEY];

  // genau sechs und genau sieben Kolleg*innen
  be = dutyBackend(pages.duties(false, 2));
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('sechs: bei genau sechs Kolleg*innen alle farbig, keine Zeile „Weitere“', koRows().length === 6 && koColors() === SIX && koMore() === null);
  be = dutyBackend(pages.duties(false, 3));
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('sechs: bei sieben Kolleg*innen „Weitere (1)“', koRows().length === 6 && koMore() === ' | Weitere (1) |  |  | 1 | 3,00');

  // ---- #7: Kreis und Balken ----------------------------------------------------------------------------------------
  const CHART_KEY = 'duties_colleagues_chart';
  const koChart = () => ko().querySelector('.mpo-addons-ko-chart');
  const koSlices = () => (koChart() ? [...koChart().querySelectorAll('.mpo-addons-ko-slice')] : []);
  const placeOf = (e) => e.getAttribute('data-mpo-addons-place');
  // Winkel eines Stücks in Grad aus seinem Pfad: Anfangspunkt nach „M“, Endpunkt des ersten Bogens; ein voller Ring 360
  const C = 100;
  const angleAt = (x, y) => (Math.atan2(x - C, C - y) * 180 / Math.PI + 360) % 360;
  const sweepOf = (path) => {
    const d = path.getAttribute('d');
    if (d.split('M').length > 2) return 360; // zwei Kreise: voller Ring
    const n = d.match(/-?[\d.]+/g).map(Number); // M x y A R R 0 large 1 x y …
    let s = angleAt(n[7], n[8]) - angleAt(n[0], n[1]);
    if (s <= 0) s += 360;
    return s;
  };
  // Zwischen den Stücken liegt eine schmale Lücke: gemessen wird darum von Stückmitte zu Stückmitte bzw. als Abstand
  // der Anfänge, nicht die gezeichnete Breite
  const startOf = (path) => { const n = path.getAttribute('d').match(/-?[\d.]+/g).map(Number); return angleAt(n[0], n[1]); };
  const koSweeps = () => {
    const sl = koSlices();
    if (sl.length === 1) return [Math.round(sweepOf(sl[0]))];
    return sl.map((p, i) => { let s = startOf(sl[(i + 1) % sl.length]) - startOf(p); if (s <= 0) s += 360; return Math.round(s); });
  };
  const koSliceColors = () => koSlices().map((sl) => (/mpo-addons-ko-color-(\w+)/.exec(sl.getAttribute('class')) || [])[1]).join(' ');
  const koCenter = () => [...koChart().querySelectorAll('text')].map((x) => x.textContent).join(' / ');
  const koViews = () => ko().querySelector('.mpo-addons-ko-views');
  const koView = (label) => [...koViews().querySelectorAll('button')].filter((b) => b.textContent === label)[0];
  const koBars = () => koPeople().map((tr) => { const b = tr.querySelector('.mpo-addons-ko-bar'); return b ? b.style.width : '-'; }).join(' ');
  const hover = (e) => e.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  const hot = () => [...ko().querySelectorAll('.mpo-addons-ko-hot')].map((e) => e.tagName.toLowerCase() + ':' + placeOf(e)).sort().join(' ');
  // Gemeinsame Dienste der neun: Fritz 4, Max 3, Bernd 2, Paula 2, Jan 2, Dora 1, Weitere 3 (Summe 17)
  const shares = (values) => values.map((v) => Math.round(v / values.reduce((a, b) => a + b, 0) * 360));

  // Meine Dienste mit neun Kolleg*innen: Kreis als Voreinstellung
  be = dutyBackend(pages.duties(false, 5));
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  t('umschalter: bei zugeklapptem Bereich nicht zu sehen', !!koViews() && koViews().hidden);
  click(ko().querySelector('.p-panel-header'));
  t('umschalter: aufgeklappt ohne Übersicht nicht zu sehen', koOpen() && koViews().hidden);
  click(ko().querySelector('.p-panel-header'));
  click(koRun());
  await wait(150);
  t('umschalter: aufgeklappt in der Titelleiste, „Kreis“ gewählt', !koViews().hidden && !!koViews().closest('.p-panel-header') &&
    koView('Kreis').getAttribute('aria-pressed') === 'true' && koView('Balken').getAttribute('aria-pressed') === 'false');
  t('kreis: Voreinstellung, neben der Tabelle, keine Balken', !!koChart() && koChart().parentNode === ko().querySelector('.mpo-addons-ko-table').parentNode.parentNode &&
    !ko().querySelector('.mpo-addons-ko-bar-cell'));
  t('kreis: so viele Stücke wie die eingeklappte Tabelle Zeilen, sechs farbige und ein graues', koSlices().length === 7 &&
    koSliceColors() === SIX + ' rest' && koSlices().map(placeOf).join(' ') === '1 2 3 4 5 6 rest');
  t('kreis: Größen nach gemeinsamen Diensten', koSweeps().join(' ') === shares([4, 3, 2, 2, 2, 1, 3]).join(' '));
  t('kreis: in der Mitte die Zahl der Kolleg*innen', koCenter() === '9 / Kolleg*innen');
  t('kreis: keine Prozentwerte', !/%/.test(koChart().textContent));
  t('kreis: echte Dienste und Stunden als Hinweis am Stück', koSlices()[1].querySelector('title').textContent === 'Muster, Max: 3 Dienste, 30,00 Stunden' &&
    koSlices()[6].querySelector('title').textContent === 'Weitere (3): 3 Dienste, 15,00 Stunden');

  hover(koPeople()[1].querySelector('.mpo-addons-ko-units'));
  t('abstimmung: Überfahren einer Zeile hebt ihr Stück hervor', hot() === 'path:2 tr:2' && koChart().classList.contains('mpo-addons-ko-hovering'));
  t('abstimmung: in der Mitte dann Dienste und Stunden dieser Zeile', koCenter() === '3 Dienste / 30,00 Stunden');
  hover(koSlices()[3]);
  t('abstimmung: Überfahren eines Stücks hebt seine Zeile hervor', hot() === 'path:4 tr:4');
  hover(koSlices()[6]);
  t('abstimmung: das graue Stück hebt „Weitere“ hervor', hot() === 'path:rest tr:rest' && koCenter() === '3 Dienste / 15,00 Stunden');
  click(koMoreRow().querySelector('button'));
  t('abstimmung: ausgeklappt gehören die übrigen zum grauen Stück, die Hervorhebung bleibt', hot() === 'path:rest tr:rest tr:rest tr:rest tr:rest');
  hover(koPeople()[7].querySelector('.mpo-addons-ko-name'));
  t('abstimmung: eine ausgeklappte Zeile hebt das graue Stück hervor, die Mitte zeigt dessen Summen', /path:rest/.test(hot()) && koCenter() === '3 Dienste / 15,00 Stunden');
  t('kreis: ausgeklappte Zeilen ändern die Stücke nicht', koSlices().length === 7);
  ko().querySelector('.mpo-addons-ko-body').dispatchEvent(new w.MouseEvent('mouseleave'));
  t('abstimmung: Verlassen hebt nichts mehr hervor', hot() === '' && koCenter() === '9 / Kolleg*innen' && !koChart().classList.contains('mpo-addons-ko-hovering'));
  click(koMoreRow().querySelector('button'));
  // Tastatur: Fokus auf „Weitere“ hebt das graue Stück hervor, Fokus aus dem Bereich heraus hebt es wieder auf
  koMoreRow().querySelector('button').dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
  t('abstimmung: Fokus auf „Weitere“ hebt das graue Stück hervor', /path:rest/.test(hot()));
  koMoreRow().querySelector('button').dispatchEvent(new w.FocusEvent('focusout', { bubbles: true, relatedTarget: koRun() }));
  t('abstimmung: Fokus verlässt den Inhalt, nichts bleibt hervorgehoben', hot() === '' && koCenter() === '9 / Kolleg*innen');

  sortBy('Stunden');
  await wait(20);
  // Stunden: Max 30, Bernd 12, Dora 12, Paula 11, Gina 10, Fritz 8, Weitere 6
  t('kreis: folgt der Sortierung nach Stunden', koSlices().length === 7 && koSweeps().join(' ') === shares([30, 12, 12, 11, 10, 8, 6]).join(' ') &&
    koSlices()[0].querySelector('title').textContent === 'Muster, Max: 3 Dienste, 30,00 Stunden');
  hover(koPeople()[2]);
  t('abstimmung: nach dem Umsortieren nach den neuen Plätzen', hot() === 'path:3 tr:3');
  sortBy('Dienste');
  await wait(20);
  t('abstimmung: die Hervorhebung übersteht das Neuzeichnen', hot() === 'path:3 tr:3');
  ko().querySelector('.mpo-addons-ko-body').dispatchEvent(new w.MouseEvent('mouseleave'));

  // Balken
  const headerClicks = koOpen();
  click(koView('Balken'));
  await wait(20);
  t('umschalter: ein Klick darauf klappt den Bereich nicht zu', headerClicks && koOpen());
  t('balken: kein Kreis, Tabelle über die ganze Breite', !koChart() && ko().querySelector('.mpo-addons-ko-table').classList.contains('mpo-addons-ko-wide') &&
    koView('Balken').getAttribute('aria-pressed') === 'true' && koView('Kreis').getAttribute('aria-pressed') === 'false');
  t('balken: gemerkt, ohne Abfrage und ohne Eintrag im Einstellungsdialog', store[CHART_KEY] === JSON.stringify('bars') && be.staffingCalls.length === 9 &&
    !w.MPO.settings.fields().some((f) => f.key === CHART_KEY));
  // nach Diensten: 4, 3, 2, 2, 2, 1 am größten Wert 4
  t('balken: jede Personenzeile hat einen Balken, bemessen am größten Wert', koBars() === '100% 75% 50% 50% 50% 25%');
  t('balken: in der Farbe der Zeile', koPeople().every((tr) => tr.querySelector('.mpo-addons-ko-bar').closest('tr') === tr));
  t('balken: die Zeile „Weitere“ hat keinen', !!koMoreRow().querySelector('.mpo-addons-ko-bar-cell') && !koMoreRow().querySelector('.mpo-addons-ko-bar'));
  click(koMoreRow().querySelector('button'));
  t('balken: ausgeklappt hat jede Person ihren eigenen', koBars() === '100% 75% 50% 50% 50% 25% 25% 25% 25%');
  sortBy('Stunden');
  await wait(20);
  t('balken: Umsortieren bemisst neu nach Stunden', koBars() === '100% 40% 40% 36.7% 33.3% 26.7% 10% 6.7% 3.3%');
  click(koMoreRow().querySelector('button'));
  click(ko().querySelector('.p-panel-header'));
  t('umschalter: zugeklappt nicht zu sehen', !koOpen() && koViews().hidden);
  click(ko().querySelector('.p-panel-header'));

  // neu laden: Balken wieder eingestellt
  be = dutyBackend(pages.duties(false, 5));
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await portalLoads('xhr');
  click(koRun());
  await wait(150);
  t('balken: nach erneutem Laden der Seite wieder eingestellt (MA-Dienste)', !koChart() && koBars() === '100% 40% 40% 36.7% 33.3% 26.7%' &&
    koView('Balken').getAttribute('aria-pressed') === 'true');
  click(koView('Kreis'));
  await wait(20);
  t('umschalter: zurück auf „Kreis“, gemerkt', koSlices().length === 7 && !ko().querySelector('.mpo-addons-ko-bar-cell') && store[CHART_KEY] === JSON.stringify('pie'));
  // das Portal zeichnet neu: Kreis bleibt, genau einmal
  pages.statsWrap(w.document).outerHTML = pages.dutyStats(POS, 'rpt');
  await wait(60);
  t('kreis: nach erneutem Rendern des Portals genau einmal da', w.document.querySelectorAll('.mpo-addons-ko-chart').length === 1 && koSlices().length === 7);
  delete store[SORT_KEY];

  // ein unbekannter gespeicherter Wert gilt als „Kreis“; ohne „Weitere“ und mit einer einzigen Kolleg*in
  store[CHART_KEY] = JSON.stringify('irgendwas');
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('kreis: unbekannter gespeicherter Wert: Kreis', !!koChart());
  t('kreis: ohne „Weitere“ nur die farbigen Stücke', koSlices().length === 4 && koSliceColors() === '1 2 3 4' && koSweeps().join(' ') === shares([3, 2, 2, 1]).join(' ') &&
    koCenter() === '4 / Kolleg*innen');
  delete store[CHART_KEY];
  const one = pages.duties();
  Object.keys(one.staffing).forEach((u) => { if (u !== 'u-3') delete one.staffing[u]; else one.staffing[u] = one.staffing[u].filter((p) => !p.shiftAssignment || /Paula|Tina/.test(JSON.stringify(p))); });
  be = dutyBackend(one);
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(150);
  t('kreis: bei nur einer Kolleg*in ein voller Ring, fehlerfrei', koRows().length === 1 && koSlices().length === 1 && koSweeps()[0] === 360 &&
    !/NaN|Infinity/.test(koSlices()[0].getAttribute('d')) && koCenter() === '1 / Kolleg*in' &&
    koSlices()[0].querySelector('title').textContent === 'Probe, Paula: 1 Dienst, 5,00 Stunden');
};
