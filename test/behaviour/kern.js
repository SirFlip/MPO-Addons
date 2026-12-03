// Verhaltenstests Kern: Speicher, Einstellungen und Einstellungsdialog, URL-Beobachtung, DOM-Helfer, API.
// Läuft über behaviour.js (allein: node behaviour.js kern); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, code, t } = h;
  let w;

  // ---- Storage ---------------------------------------------------------------
  w = load('https://portal.wrk.at/login/', pages.landing());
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
  t('settings: Gruppen als Überschriften', [...overlay.querySelectorAll('h4')].map((h) => h.textContent).join(',') === 'Allgemein,Sitzung,Kurse,Dienste,Events,Test');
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
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]));
  await wait(50);
  t('badge: nach Abwahl nicht mehr sichtbar', !w.document.querySelector('#mpo-addons-badge'));
  w = load('https://portal.wrk.at/login/#mpo-addons-settings', pages.landing());
  await wait(50);
  t('settings: Hash öffnet Overlay', !!w.document.querySelector('#mpo-addons-settings'));
  w.MPO.settings.close();
  t('settings: close entfernt den Hash', w.location.hash === '');
  await w.MPO.settings.set('core_badge', true);

  // ---- URL-Beobachtung (SPA) -------------------------------------------------
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]));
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
};
