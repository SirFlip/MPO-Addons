// Verhaltenstests: Kern (Storage, Einstellungen, URL-Beobachtung, DOM-Helfer, API) und Module.
process.on('unhandledRejection', () => {});
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const code = fs.readFileSync(__dirname + '/build-test.user.js', 'utf8');
const pages = require('./fixtures/pages.js');

const store = {}; // simuliert den GM-Speicher über mehrere "Seiten" hinweg
const okJson = (body) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body, text: async () => '' });
function load(url, html, fetchImpl) {
  const dom = new JSDOM('<!doctype html><html><head></head><body>' + html + '</body></html>',
    { url, runScripts: 'outside-only', virtualConsole: new VirtualConsole(), pretendToBeVisual: true });
  const w = dom.window;
  w.GM = { getValue: async (k) => store[k], setValue: async (k, v) => { store[k] = v; } };
  w.fetch = fetchImpl || (async () => okJson({ maxInactiveInterval: 43200 }));
  w.__MPO_ADDONS_TEST__ = (ev) => { w.__scope = ev; };
  w.eval(code);
  w.MPO = w.__scope('MPO');
  return w;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// fetch-Attrappe für die Session-API: zeichnet Aufrufe auf
function sessionFetch(current) {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, method: (init && init.method) || 'GET', body: init && init.body });
    if (/\/login\/api\/session$/.test(url)) {
      if (calls[calls.length - 1].method === 'PATCH') { current = JSON.parse(init.body).maxInactiveInterval; return okJson({ maxInactiveInterval: current }); }
      return okJson({ id: 'x', creationTime: 1, maxInactiveInterval: current });
    }
    return { ok: false, status: 404, headers: { get: () => '' } };
  };
  f.calls = calls;
  return f;
}

(async () => {
  let ok = true;
  const t = (name, cond) => { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) ok = false; };
  const windows = [];

  // ---- Storage ---------------------------------------------------------------
  let w = load('https://portal.wrk.at/login/', pages.landing()); windows.push(w);
  t('store: Backend GM.*', w.MPO.store.backend === 'GM.*');
  await w.MPO.store.set('t_obj', { a: 1, b: 'x' });
  t('store: Objekt gespeichert als JSON', store['t_obj'] === '{"a":1,"b":"x"}');
  t('store: Objekt gelesen', JSON.stringify(await w.MPO.store.get('t_obj')) === '{"a":1,"b":"x"}');
  t('store: Default bei fehlendem Wert', (await w.MPO.store.get('t_missing', 42)) === 42);

  // ---- Einstellungen ---------------------------------------------------------
  await wait(50);
  t('badge: standardmäßig sichtbar', !!w.document.querySelector('#mpo-addons-badge'));
  t('landing: Navbar-Link vorhanden', !!w.document.querySelector('#mpo-addons-nav-settings'));
  t('settings: Felder der Module angemeldet', ['core_badge', 'session_extend', 'session_target', 'niu_link', 'niu_base'].every((k) => w.MPO.settings.fields().some((f) => f.key === k)));
  t('settings: Default gelesen', (await w.MPO.settings.get('core_badge')) === true && (await w.MPO.settings.get('session_target')) === '43200');
  w.MPO.settings.define({ key: 't_text', type: 'text', def: 'abc', group: 'Test', label: 'Text' });
  w.MPO.settings.define({ key: 't_text', type: 'checkbox', def: true, group: 'Test', label: 'Doppelt' });
  t('settings: doppelter Key wird ignoriert', w.MPO.settings.fields().filter((f) => f.key === 't_text').length === 1 && w.MPO.settings.fields().find((f) => f.key === 't_text').type === 'text');

  w.document.querySelector('#mpo-addons-nav-settings').click();
  await wait(50);
  const overlay = w.document.querySelector('#mpo-addons-settings');
  t('settings: Overlay per Navbar-Link geöffnet', !!overlay);
  t('settings: alle Felder gerendert', overlay.querySelectorAll('[data-key]').length === w.MPO.settings.fields().length);
  t('settings: Gruppen als Überschriften', [...overlay.querySelectorAll('h4')].map((h) => h.textContent).join(',') === 'Allgemein,Sitzung,Kurse,Test');
  t('settings: Werte vorbelegt', overlay.querySelector('[data-key=core_badge]').checked === true && overlay.querySelector('[data-key=session_target]').value === '43200' && overlay.querySelector('[data-key=t_text]').value === 'abc');
  overlay.querySelector('[data-key=core_badge]').checked = false;
  overlay.querySelector('[data-key=session_target]').value = '21600';
  overlay.querySelector('[data-key=t_text]').value = '  neu  ';
  overlay.querySelector('button.mpo-save').click();
  await wait(50);
  t('settings: gespeichert', store['core_badge'] === 'false' && store['session_target'] === '"21600"' && store['t_text'] === '"neu"');
  t('settings: Status angezeigt', /Gespeichert/.test(overlay.querySelector('.mpo-status').textContent));
  overlay.querySelector('button.mpo-close').click();
  t('settings: geschlossen', !w.document.querySelector('#mpo-addons-settings'));

  // andere "Seite": Einstellung wirkt, Hash öffnet das Overlay
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([])); windows.push(w);
  await wait(50);
  t('badge: nach Abwahl nicht mehr sichtbar', !w.document.querySelector('#mpo-addons-badge'));
  w = load('https://portal.wrk.at/login/#mpo-addons-settings', pages.landing()); windows.push(w);
  await wait(50);
  t('settings: Hash öffnet Overlay', !!w.document.querySelector('#mpo-addons-settings'));
  w.MPO.settings.close();
  t('settings: close entfernt den Hash', w.location.hash === '');
  await w.MPO.settings.set('core_badge', true);

  // ---- URL-Beobachtung (SPA) -------------------------------------------------
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([])); windows.push(w);
  const seen = [];
  const off = w.MPO.route((u) => seen.push(u));
  t('route: sofort aufgerufen', seen.length === 1 && seen[0] === 'https://portal.wrk.at/mpo/');
  w.history.pushState(null, '', '/mpo/training/courses');
  await wait(400);
  t('route: pushState erkannt', seen.length === 2 && /training\/courses$/.test(seen[1]));
  off();
  w.history.pushState(null, '', '/mpo/training/mycourses');
  await wait(400);
  t('route: abgemeldet', seen.length === 2);

  // ---- DOM-Helfer ------------------------------------------------------------
  const btn = w.MPO.el('button', { class: 'x', title: 'T', data: { id: '7' }, disabled: true }, ['Hi', w.MPO.el('b', { text: '!' })]);
  t('el: Attribute und Kinder', btn.className === 'x' && btn.title === 'T' && btn.dataset.id === '7' && btn.hasAttribute('disabled') && btn.textContent === 'Hi!');
  const found = [];
  const stop = w.MPO.observe('tr.mpo-t', (e) => found.push(e.textContent));
  const tbody = w.document.querySelector('#coursesTable tbody');
  const tr = w.document.createElement('tr'); tr.className = 'mpo-t'; tr.textContent = 'A'; tbody.appendChild(tr);
  await wait(30);
  t('observe: später eingefügtes Element erkannt', found.length === 1 && found[0] === 'A');
  tbody.appendChild(tr); await wait(30);
  t('observe: jedes Element nur einmal', found.length === 1);
  stop();
  const tr2 = tr.cloneNode(true); tr2.textContent = 'B'; tbody.appendChild(tr2); await wait(30);
  t('observe: beendet', found.length === 1);
  const p = w.MPO.waitFor('#later', { timeout: 2000 });
  setTimeout(() => { const d = w.document.createElement('div'); d.id = 'later'; w.document.body.appendChild(d); }, 50);
  t('waitFor: löst auf, sobald das Element da ist', (await p).id === 'later');
  t('waitFor: null bei Timeout', (await w.MPO.waitFor('#never', { timeout: 50 })) === null);

  // ---- API -------------------------------------------------------------------
  const calls = [];
  w.fetch = async (url, init) => { calls.push({ url, init }); return okJson({ user: 't.test' }); };
  const user = await w.MPO.api('/mpo/api/servicegateway/user');
  t('api: relative URL auf Origin, JSON zurück', calls[0].url === 'https://portal.wrk.at/mpo/api/servicegateway/user' && calls[0].init.credentials === 'same-origin' && user.user === 't.test');
  await w.MPO.api('/x', { method: 'POST', body: { a: 1 } });
  t('api: POST mit JSON-Body', calls[1].init.method === 'POST' && calls[1].init.body === '{"a":1}' && calls[1].init.headers['Content-Type'] === 'application/json');
  w.fetch = async () => ({ ok: false, status: 403, headers: { get: () => '' } });
  let threw = false; try { await w.MPO.api('/y'); } catch (e) { threw = /HTTP 403/.test(e.message); }
  t('api: HTTP-Fehler wirft', threw);

  // ---- Modul A1: Sitzung -----------------------------------------------------
  delete store['session_last_check']; store['session_target'] = '"43200"';
  let sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/login/', pages.landing(), sf); windows.push(w);
  await wait(80);
  t('session: GET dann PATCH auf Zielwert', sf.calls.length === 2 && sf.calls[0].method === 'GET' && sf.calls[1].method === 'PATCH' && sf.calls[1].body === '{"maxInactiveInterval":43200}');
  t('session: Auswahl auf der Login-Seite nachgezogen', w.document.getElementById('maxInactiveInterval').value === '43200');
  t('session: Zeitstempel gespeichert', typeof JSON.parse(store['session_last_check']) === 'number');
  sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf); windows.push(w);
  await wait(80);
  t('session: innerhalb von 5 Minuten keine zweite Prüfung', sf.calls.length === 0);
  delete store['session_last_check'];
  sf = sessionFetch(43200);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf); windows.push(w);
  await wait(80);
  t('session: bereits lang genug, kein PATCH', sf.calls.length === 1 && sf.calls[0].method === 'GET');
  delete store['session_last_check']; store['session_target'] = '"3600"';
  sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf); windows.push(w);
  await wait(80);
  t('session: nur anheben, nie senken', sf.calls.length === 1);
  delete store['session_last_check']; store['session_extend'] = 'false';
  sf = sessionFetch(1800);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf); windows.push(w);
  await wait(80);
  t('session: abgeschaltet, kein Aufruf', sf.calls.length === 0);
  delete store['session_extend']; delete store['session_target'];

  // ---- Modul A3: Menüeintrag in MPO ------------------------------------------
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([])); windows.push(w);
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

  // ---- Modul K1: NIU-Kurslink ------------------------------------------------
  t('niu-link: auf der Startseite kein Button', !w.document.querySelector('#mpo-addons-niu-course-link'));
  // SPA-Navigation zu den Kursdetails, Angular rendert die Felder nach
  w.history.pushState(null, '', '/mpo/training/coursedetails?id=26390001');
  await wait(400);
  const main = w.document.querySelector('.layout-main');
  main.innerHTML = pages.courseDetailsHtml('26390001');
  await wait(50);
  let a = w.document.querySelector('#mpo-addons-niu-course-link');
  t('niu-link: nach SPA-Navigation eingefügt', !!a && a.href === 'https://niu.wrk.at/Kripo/Kufer/CourseDetail.aspx?CourseID=26390001');
  t('niu-link: neben dem Feld Nummer', a.previousSibling && a.previousSibling.textContent === '26390001');
  // Angular rendert das Feld neu: Button bleibt genau einmal vorhanden
  main.innerHTML = pages.courseDetailsHtml('26390001');
  await wait(50);
  t('niu-link: nach Neu-Rendern genau ein Button', w.document.querySelectorAll('#mpo-addons-niu-course-link').length === 1);
  // anderer Kurs per URL
  w.history.pushState(null, '', '/mpo/training/coursedetails?id=26390002');
  main.innerHTML = pages.courseDetailsHtml('26390002');
  await wait(400);
  a = w.document.querySelector('#mpo-addons-niu-course-link');
  t('niu-link: anderer Kurs, andere Adresse', !!a && /CourseID=26390002$/.test(a.href));
  // weg von den Kursdetails: Button verschwindet
  w.history.pushState(null, '', '/mpo/training/courses');
  await wait(400);
  t('niu-link: nach Verlassen entfernt', !w.document.querySelector('#mpo-addons-niu-course-link'));
  // interne NIU-Adresse
  store['niu_base'] = '"http://niu"';
  w = load('https://portal.wrk.at/mpo/training/coursedetails?id=26390003', pages.mpo(pages.courseDetailsHtml('26390003'))); windows.push(w);
  await wait(50);
  a = w.document.querySelector('#mpo-addons-niu-course-link');
  t('niu-link: interne Adresse aus den Einstellungen', !!a && a.href === 'http://niu/Kripo/Kufer/CourseDetail.aspx?CourseID=26390003');
  store['niu_link'] = 'false';
  w = load('https://portal.wrk.at/mpo/training/coursedetails?id=26390003', pages.mpo(pages.courseDetailsHtml('26390003'))); windows.push(w);
  await wait(50);
  t('niu-link: abgeschaltet', !w.document.querySelector('#mpo-addons-niu-course-link'));

  windows.forEach((x) => x.close());
  process.exit(ok ? 0 : 1);
})();
