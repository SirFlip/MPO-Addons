// Verhaltenstests K2: Live-Suche in der Kursliste (modules/kurs-suche.js) und das Mitlesen im Kern (core/readalong.js).
// Läuft über behaviour.js (allein: node behaviour.js k2); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, code, t } = h;
  let w;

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
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()), cf);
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
  t('kurs-suche: Links in die Kursdetails', [...ksHeads()[0].querySelectorAll('a'), ...row.querySelectorAll('a:not(.mpo-addons-niu-list-link)')].every((x) => x.getAttribute('href') === '/mpo/training/coursedetails?id=26390001'));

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
  w = load('https://portal.wrk.at/mpo/training/mycourses', pages.mpo(pages.courseList(['Alle', 'Absolvierte Kurse', 'Wunschmeldungen'], 1)), courseFetch({ list: pages.courses(true) }));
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
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()));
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
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()), cf);
  await wait(50);
  await w.fetch(API + 'withinRange', { method: 'POST', body: '{}' });
  pages.courseRows(w.document, holder.list);
  await wait(150);
  t('kurs-suche: abgeschaltet', !ksInput() && !w.document.querySelector('.mpo-addons-ks-bar') && w.fetch !== cf);
  // Kern: fetch und XMLHttpRequest der Seite sind nur umhüllt, solange ein Modul mitliest. Alle Funktionen mit
  // Schalter aus, so dass auch künftige mitlesende Module diesen Test nicht brechen.
  const switches = w.MPO.settings.fields().filter((f) => f.type === 'checkbox').map((f) => f.key);
  switches.forEach((k) => { store[k] = 'false'; });
  cf = courseFetch(holder);
  const xhrProto = (win) => [win.XMLHttpRequest.prototype.open, win.XMLHttpRequest.prototype.send];
  let nativeXhr = null;
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()), cf, (win) => { nativeXhr = xhrProto(win); });
  t('mitlesen: solange ein Modul mitliest, sind fetch und XMLHttpRequest der Seite umhüllt', w.fetch !== cf && xhrProto(w).every((f, i) => f !== nativeXhr[i]));
  await wait(50);
  t('mitlesen: liest niemand mehr mit, sind fetch und XMLHttpRequest der Seite wieder die Originale', w.fetch === cf && xhrProto(w).every((f, i) => f === nativeXhr[i]));
  switches.forEach((k) => { delete store[k]; });
};
