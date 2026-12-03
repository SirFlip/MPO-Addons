// Verhaltenstests: Kern (Storage, Einstellungen, URL-Beobachtung, DOM-Helfer, API) und Module.
process.on('unhandledRejection', () => {});
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const code = fs.readFileSync(__dirname + '/build-test.user.js', 'utf8');
const pages = require('./fixtures/pages.js');

const store = {}; // simuliert den GM-Speicher über mehrere "Seiten" hinweg
const okJson = (body) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body, text: async () => '' });
// setup(w) läuft vor dem Script, etwa um XMLHttpRequest der Seite durch eine Attrappe zu ersetzen
function load(url, html, fetchImpl, setup) {
  const dom = new JSDOM('<!doctype html><html><head></head><body>' + html + '</body></html>',
    { url, runScripts: 'outside-only', virtualConsole: new VirtualConsole(), pretendToBeVisual: true });
  const w = dom.window;
  w.GM = { getValue: async (k) => store[k], setValue: async (k, v) => { store[k] = v; }, deleteValue: async (k) => { delete store[k]; } };
  w.fetch = fetchImpl || (async () => okJson({ maxInactiveInterval: 43200 }));
  if (setup) setup(w);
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

// Wirft eine Prüfung oder bleibt der Ablauf hängen, endet der Lauf rot und nennt die letzte Prüfung, statt zu warten.
let last = '(Start)';
const abort = (why) => { console.log('FAIL ' + why + ' nach „' + last + '“'); process.exit(1); };
setTimeout(() => abort('Zeitüberschreitung (120 s)'), 120000).unref();

(async () => {
  let ok = true;
  const t = (name, cond) => { last = name; console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) ok = false; };
  const windows = [];

  // ---- Storage ---------------------------------------------------------------
  let w = load('https://portal.wrk.at/login/', pages.landing()); windows.push(w);
  t('store: Backend GM.*', w.MPO.store.backend === 'GM.*');
  await w.MPO.store.set('t_obj', { a: 1, b: 'x' });
  t('store: Objekt gespeichert als JSON', store['t_obj'] === '{"a":1,"b":"x"}');
  t('store: Objekt gelesen', JSON.stringify(await w.MPO.store.get('t_obj')) === '{"a":1,"b":"x"}');
  t('store: Default bei fehlendem Wert', (await w.MPO.store.get('t_missing', 42)) === 42);
  await w.MPO.store.remove('t_obj');
  t('store: remove löscht den Wert', !('t_obj' in store) && (await w.MPO.store.get('t_obj', 7)) === 7);
  t('kopf: Löschen im Speicher angefordert, Ungenutztes nicht', /@grant\s+GM\.deleteValue/.test(code) && /@grant\s+GM_deleteValue/.test(code) && !/GM_openInTab/.test(code));
  t('kopf: Beschreibung nennt das Portal, nicht das „MPO-Portal“', /@description\s+.*das Portal des Wiener Roten Kreuzes/.test(code) && !/MPO-Portal/.test(code));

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
  t('settings: Gruppen als Überschriften', [...overlay.querySelectorAll('h4')].map((h) => h.textContent).join(',') === 'Allgemein,Sitzung,Kurse,Dienste,Test');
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
  // Prüfung schlägt fehl: die nächste Portal-Seite prüft wieder, nicht erst nach 5 Minuten
  delete store['session_last_check']; store['session_target'] = '"43200"';
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), async () => ({ ok: false, status: 503, headers: { get: () => '' } })); windows.push(w);
  await wait(80);
  sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf); windows.push(w);
  await wait(80);
  t('session: nach HTTP-Fehler prüft die nächste Portal-Seite erneut', sf.calls.length === 2);
  delete store['session_last_check'];
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), async () => okJson({ unerwartet: true })); windows.push(w);
  await wait(80);
  sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf); windows.push(w);
  await wait(80);
  t('session: nach unerwarteter Antwort prüft die nächste Portal-Seite erneut', sf.calls.length === 2);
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
  delete store['niu_link']; delete store['niu_base'];

  // ---- Modul K2: Live-Suche in der Kursliste -----------------------------------
  const API = 'https://portal.wrk.at/mpo/api/servicegateway/courses/';
  // fetch der Seite: Kurslisten-Endpunkte liefern holder.list (mit clone(), wie eine echte Response), alles andere die Session
  const courseFetch = (holder) => async (url) => /\/courses\/(withinRange|forLoggedInUser)$/.test(String(url))
    ? { ok: true, status: 200, headers: { get: () => 'application/json' }, clone: () => ({ json: async () => JSON.parse(JSON.stringify(holder.list)) }) }
    : okJson({ maxInactiveInterval: 43200 });
  const ksInput = () => w.document.querySelector('.mpo-addons-ks-input');
  const ksCount = () => w.document.querySelector('.mpo-addons-ks-count').textContent;
  const ksOn = () => w.document.querySelector('app-courseview').getAttribute('data-mpo-addons-ks') === 'on';
  const ksBody = () => w.document.querySelector('tbody.mpo-addons-ks-body');
  const ksHeads = () => [...ksBody().children].filter((e) => e.tagName === 'TD');
  const ksRows = () => [...ksBody().children].filter((e) => e.tagName === 'TR');
  const ksTitles = () => ksHeads().map((h) => h.querySelector('a').textContent);
  const cellText = (tr, i) => tr.children[i].querySelector('.responsiveContent').textContent.replace(/\s+/g, ' ').trim();
  const type = async (text) => { ksInput().value = text; ksInput().dispatchEvent(new w.Event('input', { bubbles: true })); await wait(150); };

  store['courses_rows'] = '"0"'; // K3 kommt weiter unten
  const holder = { list: pages.courses() };
  let cf = courseFetch(holder);
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()), cf); windows.push(w);
  await wait(50);
  t('kurs-suche: Suchfeld direkt über der Tabelle', !!ksInput() && w.document.querySelector('app-courseview p-table').previousElementSibling.className === 'mpo-addons-ks-bar');
  t('kurs-suche: Feld steht rechts vom Zähler, ohne Tabs keine Markierung für die Tab-Zeile', ksInput().previousElementSibling.className === 'mpo-addons-ks-count' &&
    !w.document.querySelector('[data-mpo-addons-ks-tabs]'));
  // das Portal lädt die Liste (Angular ruft fetch der Seite) und rendert die erste Seite
  await w.fetch(API + 'withinRange', { method: 'POST', body: '{}' });
  pages.courseRows(w.document, holder.list);
  await wait(150);
  t('kurs-suche: ohne Eingabe bleibt die Tabelle des Portals', !ksOn() && ksCount() === '');

  await type('bls');
  t('kurs-suche: Treffer aus der ganzen Liste, nach Beginn sortiert', ksOn() && ksTitles().join('|') === 'SAN - Fortbildung - § 50 - BLS-Training|SEF - Ausbildung - Fahrsicherheitstraining');
  t('kurs-suche: Zähler', ksCount() === '2 von 4 Kursen');
  t('kurs-suche: Beschreibung nur, wenn der Treffer sonst nicht zu sehen wäre', ksBody().querySelectorAll('.mpo-addons-ks-desc').length === 1 &&
    /BLS nicht enthalten/.test(ksHeads()[1].querySelector('.mpo-addons-ks-desc').textContent));
  let row = ksRows()[0];
  t('kurs-suche: Zeile im Aufbau des Portals', row.children.length === 11 && row.hasAttribute('_ngcontent-ng-c1') && ksHeads()[0].getAttribute('colspan') === '8' &&
    ksHeads()[0].className === 'rowHeader' && ksHeads()[0].hasAttribute('_ngcontent-ng-c1'));
  t('kurs-suche: Zellen aus den Kursdaten', cellText(row, 1) === '26390001' && cellText(row, 2) === '02.12.2026 18:30' && cellText(row, 3) === '02.12.2026 20:00' &&
    cellText(row, 4) === 'SanArena, ABZ' && cellText(row, 5) === 'SAN' && cellText(row, 6) === 'Offen (3/20)' &&
    cellText(row, 7) === '§50 Wahlthema (2h) §47 Fachliche Fortbildung' && cellText(row, 8) === 'EA-SAN' && cellText(row, 9) === '2 h');
  t('kurs-suche: Links in die Kursdetails', [...ksHeads()[0].querySelectorAll('a'), ...row.querySelectorAll('a')].every((x) => x.getAttribute('href') === '/mpo/training/coursedetails?id=26390001'));

  await type('gerätekunde');
  t('kurs-suche: Untertitel des Anrechnungskurses durchsucht und angezeigt', ksTitles().join('|') === 'SAN-Fortbildung/Übung' &&
    /Gerätekunde/.test(ksHeads()[0].textContent) && !ksBody().querySelector('.mpo-addons-ks-desc'));
  row = ksRows()[0];
  t('kurs-suche: ohne Uhrzeit, Ort und Stunden bleiben die Zellen leer', cellText(row, 2) === '03.12.2026' && cellText(row, 4) === '' && cellText(row, 9) === '' && cellText(row, 5) === 'SAN, Anrechnungskurs');
  await type('  UBUNG   testthema ');
  t('kurs-suche: mehrere Wörter, Groß/Klein und Umlaute egal', ksTitles().join('|') === 'SAN - Fortbildung - § 50 - Testthema Übung');
  await type('26390004');
  t('kurs-suche: Kursnummer', ksTitles().join('|') === 'SEF - Ausbildung - Fahrsicherheitstraining' && !ksBody().querySelector('.mpo-addons-ks-desc'));
  await type('gibtesnicht');
  t('kurs-suche: kein Treffer', ksHeads().length === 0 && !!ksBody().querySelector('tr.mpo-addons-ks-empty') && ksCount() === '0 von 4 Kursen');
  ksInput().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await wait(30);
  t('kurs-suche: Esc leert das Feld, Tabelle des Portals ist zurück', ksInput().value === '' && !ksOn() && ksBody().children.length === 0);

  // neue Suche im Portal ersetzt die Daten
  await type('fortbildung');
  holder.list = pages.courses().slice(0, 1);
  await w.fetch(API + 'withinRange', { method: 'POST', body: '{}' });
  await wait(150);
  t('kurs-suche: neue Portal-Suche aktualisiert die Treffer', ksCount() === '1 von 1 Kursen' && ksTitles().length === 1);
  holder.list = pages.courses();
  await w.fetch(API + 'withinRange', { method: 'POST', body: '{}' });
  await type('bls');

  // Klick auf einen Treffer: SPA-Navigation (URL + popstate), danach zurück: Eingabe ist noch da
  let pops = 0; w.addEventListener('popstate', () => pops++);
  ksHeads()[0].querySelector('a').click();
  t('kurs-suche: Klick navigiert ohne Neuladen in die Kursdetails', w.location.pathname + w.location.search === '/mpo/training/coursedetails?id=26390001' && pops === 1);
  w.document.querySelector('.layout-main').innerHTML = pages.courseDetailsHtml('26390001');
  await wait(300);
  w.history.pushState(null, '', '/mpo/training/courses');
  w.document.querySelector('.layout-main').innerHTML = pages.courseList();
  await wait(300);
  t('kurs-suche: nach der Rückkehr steht die Eingabe wieder im neuen Suchfeld', w.document.querySelectorAll('.mpo-addons-ks-bar').length === 1 && ksInput().value === 'bls' && ksOn() && ksTitles().length === 2);

  // „Meine Kurse“: Status aus assignmentState, Tabs schränken die Liste ein
  w = load('https://portal.wrk.at/mpo/training/mycourses', pages.mpo(pages.courseList(['Alle', 'Absolvierte Kurse', 'Wunschmeldungen'], 1)), courseFetch({ list: pages.courses(true) })); windows.push(w);
  await wait(50);
  t('kurs-suche: Meine Kurse, Rahmen mit der Tab-Zeile ist markiert (Feld rückt per CSS in diese Zeile)',
    w.document.querySelector('p-tabs').parentNode.hasAttribute('data-mpo-addons-ks-tabs') && /\[data-mpo-addons-ks-tabs\] \.mpo-addons-ks-bar\s*\{[^}]*position:\s*absolute/.test(w.document.head.textContent));
  await w.fetch(API + 'forLoggedInUser', { method: 'POST', body: '{}' });
  await type('san');
  t('kurs-suche: Meine Kurse, Tab „Absolvierte Kurse“', ksCount() === '1 von 2 Kursen' && ksTitles()[0] === 'SAN - Fortbildung - § 50 - Testthema Übung' && cellText(ksRows()[0], 6) === 'Angemeldet');
  [...w.document.querySelectorAll('p-tab')].forEach((tab, i) => tab.setAttribute('data-p-active', String(i === 2)));
  await wait(200);
  t('kurs-suche: Tab-Wechsel zu „Wunschmeldungen“ zieht nach', ksCount() === '1 von 1 Kursen' && ksTitles()[0] === 'SAN-Fortbildung/Übung' && cellText(ksRows()[0], 6) === 'Storniert');
  [...w.document.querySelectorAll('p-tab')].forEach((tab, i) => tab.setAttribute('data-p-active', String(i === 0)));
  await wait(200);
  t('kurs-suche: Tab „Alle“', ksCount() === '3 von 4 Kursen');

  // Ersatzmodus: nur die sichtbaren Zeilen des Portals filtern
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList())); windows.push(w);
  await wait(50);
  let tb = pages.courseRows(w.document, pages.courses());
  await type('bls');
  const hidden = () => [...tb.children].map((e) => (e.classList.contains('mpo-addons-ks-hide') ? 'x' : 'o')).join('');
  t('kurs-suche: ohne Daten werden die sichtbaren Zeilen gefiltert', !ksOn() && hidden() === 'xxooxxxx' && /^1 von 4 Kursen auf dieser Listenseite/.test(ksCount()));
  pages.courseRows(w.document, pages.courses().slice(2)); // Angular blättert
  await wait(200);
  t('kurs-suche: ohne Daten, nach dem Blättern nachgezogen', hidden() === 'xxxx' && /^0 von 2 Kursen/.test(ksCount()));
  await type('');
  t('kurs-suche: ohne Daten, Feld leer zeigt wieder alles', hidden() === 'oooo' && ksCount() === '');

  // abgeschaltet: kein Suchfeld. fetch der Seite bleibt umhüllt, solange ein anderes Modul mitliest (D2)
  store['courses_search'] = 'false';
  cf = courseFetch(holder);
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()), cf); windows.push(w);
  await wait(50);
  await w.fetch(API + 'withinRange', { method: 'POST', body: '{}' });
  pages.courseRows(w.document, holder.list);
  await wait(150);
  t('kurs-suche: abgeschaltet', !ksInput() && !w.document.querySelector('.mpo-addons-ks-bar') && w.fetch !== cf);
  // Kern: fetch und XMLHttpRequest der Seite sind nur umhüllt, solange ein Modul mitliest
  store['duties_colleagues'] = 'false';
  cf = courseFetch(holder);
  const xhrProto = (win) => [win.XMLHttpRequest.prototype.open, win.XMLHttpRequest.prototype.send];
  let nativeXhr = null;
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()), cf, (win) => { nativeXhr = xhrProto(win); }); windows.push(w);
  t('mitlesen: solange ein Modul mitliest, sind fetch und XMLHttpRequest der Seite umhüllt', w.fetch !== cf && xhrProto(w).every((f, i) => f !== nativeXhr[i]));
  await wait(50);
  t('mitlesen: liest niemand mehr mit, sind fetch und XMLHttpRequest der Seite wieder die Originale', w.fetch === cf && xhrProto(w).every((f, i) => f === nativeXhr[i]));
  delete store['courses_search']; delete store['duties_colleagues'];

  // ---- Modul K3: Zeilen pro Seite ------------------------------------------------
  // Attrappe für die PrimeNG-Auswahl: Klick klappt auf (Liste hängt am body, per aria-controls zu finden),
  // Klick auf einen Eintrag setzt den Wert und klappt zu.
  function fakeSelect(win) {
    const sel = win.document.querySelector('p-paginator p-select');
    const lab = sel.querySelector('.p-select-label');
    const state = { opens: 0, picks: [] };
    sel.addEventListener('click', () => {
      if (sel.classList.contains('p-disabled')) return;
      const open = win.document.getElementById('pn_id_1_list');
      if (open) { open.remove(); lab.setAttribute('aria-expanded', 'false'); return; }
      state.opens++;
      const ul = win.document.createElement('ul'); ul.id = 'pn_id_1_list';
      ['10', '20', '50', '100'].forEach((n) => {
        const li = win.document.createElement('li'); li.setAttribute('role', 'option'); li.textContent = n;
        li.addEventListener('click', () => { state.picks.push(n); lab.textContent = n; lab.setAttribute('aria-expanded', 'false'); ul.remove(); });
        ul.appendChild(li);
      });
      win.document.body.appendChild(ul);
      lab.setAttribute('aria-expanded', 'true');
    });
    state.sel = sel; state.label = () => lab.textContent;
    return state;
  }
  const busy = () => w.document.documentElement.classList.contains('mpo-addons-rows-busy');

  delete store['courses_rows']; // Standard: 20
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList())); windows.push(w);
  let fs2 = fakeSelect(w);
  await wait(200);
  t('kurs-zeilen: wartet, solange die Auswahl deaktiviert ist', fs2.opens === 0 && fs2.label() === '10');
  ksInput().focus(); // jemand tippt gerade im Suchfeld
  fs2.sel.classList.remove('p-disabled'); // Tabelle hat Daten
  await wait(700);
  t('kurs-zeilen: wartet, solange jemand tippt', fs2.opens === 0 && fs2.label() === '10');
  ksInput().blur();
  await wait(700);
  t('kurs-zeilen: klappt auf und hält die Auswahl währenddessen unsichtbar', fs2.opens === 1 && busy());
  await wait(1000);
  t('kurs-zeilen: Standard 20 gewählt', fs2.label() === '20' && fs2.picks.join() === '20' && !busy() && !w.document.getElementById('pn_id_1_list'));
  fs2.sel.querySelector('.p-select-label').textContent = '10'; // von Hand zurückgestellt
  await wait(700);
  t('kurs-zeilen: je Tabelle nur einmal', fs2.opens === 1 && fs2.label() === '10');

  store['courses_rows'] = '"100"';
  w = load('https://portal.wrk.at/mpo/training/mycourses', pages.mpo(pages.courseList().replace(' p-disabled', ''))); windows.push(w);
  fs2 = fakeSelect(w);
  await wait(1200);
  t('kurs-zeilen: eingestellter Wert 100 auf „Meine Kurse“', fs2.label() === '100' && fs2.opens === 1);
  store['courses_rows'] = '"0"';
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList().replace(' p-disabled', ''))); windows.push(w);
  fs2 = fakeSelect(w);
  await wait(700);
  t('kurs-zeilen: Portal-Standard lässt die Auswahl in Ruhe', fs2.opens === 0 && fs2.label() === '10');
  delete store['courses_rows'];

  // ---- Modul D1: Statistik, Personalpositionen ohne Dienste ---------------------------
  const HIDE = 'mpo-addons-ds-hide';
  const POS = [{ name: 'Testposition A', hours: 24, count: 2 }, { name: 'Testposition B', hours: 0, count: 0 }, { name: 'Testposition C', hours: 12.5, count: 1 }];
  const pos = () => pages.positionRows(w.document);
  const shown = () => pos().rows.map((r) => (r.classList.contains(HIDE) ? 'x' : 'o')).join('');
  const count = (i) => pos().rows[i].children[2].querySelector('span').firstChild; // Textknoten der Spalte „Anzahl“
  const started = () => Object.keys(w.__scope('__started')).indexOf('modules/dienste-statistik.js') >= 0;
  const dienstGrid = () => [...w.document.querySelectorAll('.bottomborder')].find((h) => /^Dienst\s*$/.test(h.children[0].textContent)).parentNode;

  // MA-Dienste (RPT): das Portal lässt Zeilen mit Anzahl 0 stehen
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS)); windows.push(w);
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
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties()); windows.push(w);
  await wait(50);
  t('dienste-statistik: ohne Bereich „Statistik“ passiert nichts', started() && !w.document.querySelector('.bottomborder'));
  w.document.querySelector('.p-datatable-header').insertAdjacentHTML('beforeend', pages.dutyStats(POS, 'rpt'));
  await wait(30);
  t('dienste-statistik: später eingefügter Bereich wird bereinigt', shown() === 'oxo');

  // Meine Dienste (MPO), per Navigation ohne Neuladen erreicht; schmale Ansicht mit „Personalpos.“
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([])); windows.push(w);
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
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS)); windows.push(w);
  await wait(50);
  t('dienste-statistik: vom Portal geleerte Zeile bleibt unberührt', started() && pos().rows[1].children.length === 0 && !w.document.querySelector('.' + HIDE));

  // abgeschaltet: die Statistik bleibt, wie das Portal sie zeigt
  store['duties_stats_hide_empty'] = 'false';
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS)); windows.push(w);
  await wait(50);
  t('dienste-statistik: abgeschaltet, nichts ausgeblendet', started() && shown() === 'ooo' && !w.document.querySelector('.' + HIDE));
  delete store['duties_stats_hide_empty'];
  t('settings: Feld für D1 in der Gruppe „Dienste“, Standard an', w.MPO.settings.fields().some((f) => f.key === 'duties_stats_hide_empty' && f.group === 'Dienste' && f.def === true &&
    f.label === 'Statistik: Personalpositionen ohne Dienste ausblenden'));

  // ---- Modul D2: Bereich „Kolleg*innen“ in MA-Dienste und Meine Dienste -----------------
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
  const storedBefore = Object.keys(store).sort().join();
  let be = dutyBackend(pages.duties(), 80);
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch); windows.push(w);
  await portalLoads();
  t('kollegen: Bereich in Meine Dienste direkt nach „Statistik“, im Aufbau der Portal-Bereiche', koStarted() && !!ko() &&
    ko().parentNode.previousElementSibling === pages.statsWrap(w.document) && ko().parentNode.className.split(' ')[0] === 'mt-1' &&
    ko().classList.contains('p-panel') && !!ko().querySelector('.p-panel-header') && !!ko().querySelector('.p-panel-content'));
  t('kollegen: zugeklappt, Titel „Kolleg*innen einblenden“, „Berechnen“ in der Titelleiste', !koOpen() && koTitle() === 'Kolleg*innen einblenden' &&
    koRun().textContent === 'Berechnen' && !!koRun().closest('.p-panel-header'));
  await wait(100);
  t('kollegen: ohne Klick auf „Berechnen“ keine Abfrage des Scripts', be.staffingCalls.length === 0 && be.shiftCalls === 1);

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
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), be.fetch); windows.push(w);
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
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(), be.fetch, be.xhr); windows.push(w);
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
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr); windows.push(w);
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
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch); windows.push(w);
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
  }); windows.push(w);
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
  }); windows.push(w);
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
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr); windows.push(w);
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
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch); windows.push(w);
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
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr); windows.push(w);
  await portalLoads('xhr');
  await wait(50);
  t('kollegen: abgeschaltet, kein Bereich in MA-Dienste', koStarted() && !w.document.querySelector('.mpo-addons-ko'));
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch); windows.push(w);
  await portalLoads();
  await wait(50);
  t('kollegen: abgeschaltet, kein Bereich in Meine Dienste, keine Abfrage', koStarted() && !w.document.querySelector('.mpo-addons-ko') && be.staffingCalls.length === 0);
  delete store['duties_colleagues'];
  t('settings: Feld für D2 in der Gruppe „Dienste“, Standard an', w.MPO.settings.fields().some((f) => f.key === 'duties_colleagues' && f.group === 'Dienste' && f.def === true &&
    f.label === 'Bereich „Kolleg*innen“ in MA-Dienste und Meine Dienste'));

  windows.forEach((x) => x.close());
  process.exit(ok ? 0 : 1);
})().catch((err) => abort('Abbruch: ' + ((err && err.stack) || err)));
