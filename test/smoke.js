// Smoke-Test: lädt das gebaute Userscript in jsdom für mehrere Portal-URLs und prüft,
// dass die richtigen Module starten, die Bibliotheken ankommen und nichts wirft.
process.on('unhandledRejection', () => { /* Netzwerk-Rejections in jsdom */ });
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const code = fs.readFileSync(__dirname + '/build-test.user.js', 'utf8');
const pages = require('./fixtures/pages.js');

const ALL = ['modules/badge.js', 'modules/session.js'];
const READ_ALONG_EVERYWHERE = ['modules/dienste-kollegen.js', 'modules/events-heute.js']; // starten überall in MPO und RPT, damit das Mitlesen vor der Navigation läuft
const MPO_ALL = ALL.concat(['modules/mpo-menu.js', 'modules/niu-kurslink.js', 'modules/kurs-suche.js', 'modules/kurs-zeilen.js'], READ_ALONG_EVERYWHERE);
const DUTIES = ['modules/dienste-statistik.js', 'modules/dienste-scroll.js'];
const POSITIONS = [{ name: 'Testposition A', hours: 24, count: 2 }, { name: 'Testposition B', hours: 0, count: 0 }, { name: 'Testposition C', hours: 12.5, count: 1 }];
// Zeile B ist ausgeblendet, A, C und „Gesamt“ nicht, im Raster „Dienst“ nichts; die Klasse blendet per CSS aus
const dutyCheck = (w) => { const t = pages.positionRows(w.document);
  return [t.rows.map((r) => (r.classList.contains('mpo-addons-ds-hide') ? 'x' : 'o')).join('') === 'oxo', !t.total.classList.contains('mpo-addons-ds-hide'),
    w.document.querySelectorAll('.mpo-addons-ds-hide').length === 1, w.document.documentElement.hasAttribute('data-mpo-addons-dsc'), /\.mpo-addons-ds-hide\s*\{\s*display:\s*none\s*!important/.test(w.document.head.textContent)]; };
// D2: genau ein Bereich „Kolleg*innen“ direkt nach „Statistik“, zugeklappt, mit „Berechnen“ in der Titelleiste
const colleagueCheck = (w) => { const all = w.document.querySelectorAll('#mpo-addons-ko, .mpo-addons-ko'), ko = all[0];
  return [all.length === 1, !!ko && ko.parentNode.previousElementSibling === pages.statsWrap(w.document),
    !!ko && ko.querySelector('.mpo-addons-ko-content').hidden, !!ko && ko.querySelector('.p-panel-header button.mpo-addons-ko-run').textContent === 'Berechnen']; };
const todayCheck = (w) => { const all = w.document.querySelectorAll('.mpo-addons-today'), b = all[0];
  return [all.length === 1, !!b && !!b.nextElementSibling.querySelector('.pi-chevron-left'), !!b && b.querySelector('button').disabled,
    !!b && b.querySelector('button').textContent === 'Heute', !!b && b.title === 'Subtage werden geladen'];
};
const cases = [
  { url: 'https://portal.wrk.at/login/', html: pages.landing(),
    expectScripts: ALL.concat(['modules/landing.js']),
    check: (w) => [!!w.document.querySelector('#mpo-addons-badge'), /MPO\+ \d+\.\d+\.\d+/.test(w.document.querySelector('#mpo-addons-badge').textContent),
      !!w.document.querySelector('#navbarSupportedContent ul.navbar-nav li.nav-item a#mpo-addons-nav-settings')] },
  { url: 'https://portal.wrk.at/mpo/', html: pages.mpoStart([{ nr: '26390000', titel: 'Testkurs', von: '20.10.2026', bis: '20.10.2026', ort: 'ABZ;110', status: 'Angemeldet' }]),
    expectScripts: MPO_ALL,
    check: (w) => { const cfg = w.document.querySelector('a[routerlink="/config"]').closest('li');
      return [!!w.document.querySelector('#mpo-addons-badge'), !w.document.querySelector('#mpo-addons-niu-course-link'),
        !!cfg.nextElementSibling && !!cfg.nextElementSibling.querySelector('#mpo-addons-menu-settings'),
        cfg.nextElementSibling.querySelector('a').className === cfg.querySelector('a').className]; } },
  { url: 'https://portal.wrk.at/mpo/training/coursedetails?id=26390000', html: pages.mpo(pages.courseDetailsHtml('26390000')),
    expectScripts: MPO_ALL,
    check: (w) => { const a = w.document.querySelector('#mpo-addons-niu-course-link');
      const css = w.document.head.textContent;
      return [!!a, a && a.href === 'https://niu.wrk.at/Kripo/Kufer/CourseDetail.aspx?CourseID=26390000', a && a.target === '_blank',
        a && a.parentNode === w.document.querySelector('.field strong').closest('label').nextElementSibling,
        // Portal-Regel "a:visited { color: blau }" darf den Button nicht umfärben (0.1.1)
        /#mpo-addons-niu-course-link:visited[^{]*\{[^}]*color:[^}]*!important/.test(css)]; } },
  { url: 'https://portal.wrk.at/mpo/training/courses', html: pages.mpo(pages.courseList()),
    expectScripts: MPO_ALL,
    check: (w) => [w.document.querySelectorAll('app-courseview .mpo-addons-ks-bar input.mpo-addons-ks-input').length === 1,
      !w.document.querySelector('app-courseview').hasAttribute('data-mpo-addons-ks'),
      /app-courseview\[data-mpo-addons-ks="on"\] p-paginator/.test(w.document.head.textContent),
      // K4: Portal-Regel "a:visited { color: blau }" darf das NIU-Symbol nicht umfärben
      /\.mpo-addons-niu-list-link:visited[^{]*\{[^}]*color:[^}]*!important/.test(w.document.head.textContent)] },
  { url: 'https://portal.wrk.at/mpo/training/mycourses', html: pages.mpo(pages.courseList(['Alle', 'Absolvierte Kurse', 'Wunschmeldungen'], 0)),
    expectScripts: MPO_ALL,
    check: (w) => [w.document.querySelectorAll('.mpo-addons-ks-input').length === 1] },
  { url: 'https://portal.wrk.at/rpt/', html: '<div id="app"></div>',
    expectScripts: ALL.concat(READ_ALONG_EVERYWHERE),
    check: (w) => [!w.document.querySelector('.mpo-addons-ko')] },
  // D1: Statistik in MA-Dienste (RPT) und Meine Dienste (MPO), je eine Personalposition ohne Dienste
  // D2: Bereich „Kolleg*innen“ auf denselben Seiten
  { url: 'https://portal.wrk.at/rpt/workingtime/employeeshifts', html: pages.rptDuties(POSITIONS),
    expectScripts: ALL.concat(READ_ALONG_EVERYWHERE, DUTIES),
    check: (w) => dutyCheck(w).concat(colleagueCheck(w)) },
  { url: 'https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', html: pages.mpoDuties(POSITIONS, true),
    expectScripts: MPO_ALL.concat(DUTIES),
    check: (w) => dutyCheck(w).concat(colleagueCheck(w)) },
  { url: 'https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', html: pages.mpoDuties(POSITIONS),
    expectScripts: MPO_ALL.concat(DUTIES),
    check: colleagueCheck },
  // E1: genau ein Knopf „Heute“ direkt vor dem Zurück-Knopf der Tagesauswahl, gesperrt, solange die Subtage fehlen;
  // das zweite Auswahlfeld („Fixiert“) bekommt keinen
  { url: 'https://portal.wrk.at/rpt/planning/event/detail/00000000-0000-4000-8000-000000000001?dayId=x&tab=planner', html: pages.rptEvent('Tag 3 - Do 03.12.2026'),
    expectScripts: ALL.concat(READ_ALONG_EVERYWHERE),
    check: todayCheck },
  { url: 'https://portal.wrk.at/mpo/rpt/mpoevent/00000000-0000-4000-8000-000000000001?day=x', html: pages.mpoEvent('Tag 3 - Do 03.12.2026'),
    expectScripts: MPO_ALL,
    check: todayCheck },
  // Login bei Keycloak: @match greift dort nicht, und auch der Dispatcher darf nichts starten
  { url: 'https://id.wrk.at/realms/wrk/protocol/openid-connect/auth?client_id=loginportal-production', html: '<form id="kc-form-login"></form>',
    expectScripts: [],
    check: (w) => [!w.document.querySelector('#mpo-addons-badge')] },
];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.log('FAIL Zeitüberschreitung (60 s)'); process.exit(1); }, 60000).unref();

(async () => {
  let ok = true;
  for (const c of cases) {
    const errors = [];
    const vc = new VirtualConsole();
    vc.on('jsdomError', (e) => errors.push(String(e && e.message || e)));
    vc.on('error', (...a) => errors.push(a.map(String).join(' ')));
    const dom = new JSDOM('<!doctype html><html><head></head><body>' + c.html + '</body></html>',
      { url: c.url, runScripts: 'outside-only', virtualConsole: vc, pretendToBeVisual: true });
    const w = dom.window;
    const store = {};
    w.GM = { getValue: async (k) => store[k], setValue: async (k, v) => { store[k] = v; } };
    w.fetch = async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ maxInactiveInterval: 43200 }) });
    let scope = null;
    w.__MPO_ADDONS_TEST__ = (ev) => { scope = ev; };
    try { w.eval(code); } catch (e) { errors.push('eval: ' + e.message); }
    await wait(80);

    const started = scope ? Object.keys(scope('__started')).sort() : [];
    const expected = c.expectScripts.slice().sort();
    const globals = (c.expectGlobals || []).filter((g) => scope && scope('typeof ' + g) === 'undefined');
    const failed = [];
    let checks = [];
    try { checks = c.check ? (await c.check(w)) : []; } catch (e) { failed.push('check wirft: ' + e.message); }
    if (JSON.stringify(started) !== JSON.stringify(expected)) failed.push('Module: ' + JSON.stringify(started) + ' erwartet ' + JSON.stringify(expected));
    if (globals.length) failed.push('Globals fehlen: ' + globals.join(', '));
    checks.forEach((v, i) => { if (!v) failed.push('check[' + i + ']'); });
    const realErrors = errors.filter((e) => !/Not implemented|Could not load/.test(e));
    if (realErrors.length) failed.push('Fehler: ' + realErrors.join(' | '));

    console.log((failed.length ? 'FAIL ' : 'ok   ') + c.url + (failed.length ? '\n     ' + failed.join('\n     ') : ''));
    if (failed.length) ok = false;
    w.close();
  }
  process.exit(ok ? 0 : 1);
})().catch((err) => { console.log('FAIL Abbruch: ' + ((err && err.stack) || err)); process.exit(1); });
