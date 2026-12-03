// Verhaltenstests K4: NIU-Symbol hinter der Kursnummer in der Kursliste (modules/niu-kurslink.js).
// Läuft über behaviour.js (allein: node behaviour.js k4); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, t } = h;
  let w;

  const API = 'https://portal.wrk.at/mpo/api/servicegateway/courses/';
  const courseFetch = (list) => async (url) => /\/courses\/(withinRange|forLoggedInUser)$/.test(String(url))
    ? { ok: true, status: 200, headers: { get: () => 'application/json' }, clone: () => ({ json: async () => JSON.parse(JSON.stringify(list)) }) }
    : okJson({ maxInactiveInterval: 43200 });
  const icons = () => [...w.document.querySelectorAll('.mpo-addons-niu-list-link')];
  const numeric = (l) => l.filter((c) => /^\d+$/.test(c.id)).length; // Anrechnungskurse (A…) gibt es im NIU nicht
  const niu = (id) => 'https://niu.wrk.at/Kripo/Kufer/CourseDetail.aspx?CourseID=' + id;

  store['courses_rows'] = '"0"'; // K3 bleibt hier still
  const list = pages.courses();
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()), courseFetch(list));
  await wait(50);
  await w.fetch(API + 'withinRange', { method: 'POST', body: '{}' });
  const tbody = pages.courseRows(w.document, list);
  await wait(50);
  let ic = icons();
  t('niu-liste: je Kurs ein Symbol, nur in der Spalte Nr', ic.length === numeric(list) &&
    ic.every((a) => a.parentNode.parentNode.querySelector('.p-column-title').textContent === 'Nr'));
  t('niu-liste: Anrechnungskurs ohne Symbol', [...tbody.querySelectorAll('tr .responsiveContent')].some((s) => s.textContent === 'A2639002' && s.children.length === 1));
  t('niu-liste: direkt hinter der Kursnummer, Ziel im NIU, neuer Tab', ic[0].previousSibling.textContent === '26390003' &&
    ic[0].href === niu('26390003') && ic[0].target === '_blank' && ic[0].title === 'Kurs 26390003 im NIU öffnen');
  t('niu-liste: nur das Symbol, kein Text', ic[0].textContent === '' && !!ic[0].querySelector('.pi-external-link'));
  t('niu-liste: Titelzeile ohne Symbol', !w.document.querySelector('td.rowHeader .mpo-addons-niu-list-link'));
  t('niu-liste: Kursnummer in der Zelle unverändert', tbody.querySelector('tr .responsiveContent').textContent === '26390003');

  // ein Klick auf das Symbol löst nichts in der Zeile des Portals aus
  let rowClicks = 0;
  tbody.addEventListener('click', () => rowClicks++);
  ic[0].addEventListener('click', (ev) => ev.preventDefault()); // jsdom soll nicht navigieren
  ic[0].click();
  t('niu-liste: Klick bleibt beim Symbol', rowClicks === 0);

  // Angular behält die Zeile und tauscht nur die Nummer (Blättern)
  tbody.querySelector('tr .responsiveContent a').textContent = '26390009';
  await wait(30);
  ic = icons();
  t('niu-liste: neue Kursnummer, neues Ziel, weiter genau ein Symbol', ic.length === numeric(list) && ic[0].href === niu('26390009') &&
    ic[0].previousSibling.textContent === '26390009');
  // Angular ersetzt nur den Link, die Zelle bleibt
  const span = tbody.querySelector('tr .responsiveContent');
  const fresh = w.document.createElement('a'); fresh.textContent = '26390008';
  span.replaceChild(fresh, span.querySelector('a:not(.mpo-addons-niu-list-link)'));
  await wait(30);
  t('niu-liste: neuer Link in derselben Zelle, genau ein Symbol dahinter', span.querySelectorAll('.mpo-addons-niu-list-link').length === 1 &&
    span.lastChild.previousSibling === fresh && span.lastChild.href === niu('26390008'));
  // Angular rendert die Zeilen neu
  pages.courseRows(w.document, list);
  await wait(50);
  t('niu-liste: nach Neu-Rendern je Kurs genau ein Symbol', icons().length === numeric(list));

  // Zeilen der Live-Suche (K2) bekommen das Symbol ebenso
  const input = w.document.querySelector('.mpo-addons-ks-input');
  input.value = 'bls'; input.dispatchEvent(new w.Event('input', { bubbles: true }));
  await wait(150);
  ic = [...w.document.querySelectorAll('tbody.mpo-addons-ks-body .mpo-addons-niu-list-link')];
  t('niu-liste: auch in den Treffern der Live-Suche', ic.length === 2 && ic[0].href === niu('26390001') && ic[0].previousSibling.textContent === '26390001');

  // Meine Kurse, interne NIU-Adresse
  store['niu_base'] = '"http://niu"';
  w = load('https://portal.wrk.at/mpo/training/mycourses', pages.mpo(pages.courseList(['Alle', 'Absolvierte Kurse', 'Wunschmeldungen'], 0)), courseFetch(pages.courses(true)));
  await wait(50);
  pages.courseRows(w.document, pages.courses(true));
  await wait(50);
  ic = icons();
  t('niu-liste: Meine Kurse, interne Adresse aus den Einstellungen', ic.length > 0 && ic[0].href.indexOf('http://niu/Kripo/Kufer/CourseDetail.aspx?CourseID=') === 0);

  // Startseite: Tabelle „Deine nächsten Kurse“ ist keine Kursliste
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([{ nr: '26390001', titel: 'Test', von: '', bis: '', ort: '', status: '' }]));
  await wait(50);
  t('niu-liste: nicht auf der Startseite', icons().length === 0);

  // abgeschaltet; K1 läuft davon unabhängig weiter
  store['niu_list_link'] = 'false';
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()), courseFetch(list));
  await wait(50);
  pages.courseRows(w.document, list);
  await wait(50);
  t('niu-liste: abgeschaltet', icons().length === 0);
  w = load('https://portal.wrk.at/mpo/training/coursedetails?id=26390003', pages.mpo(pages.courseDetailsHtml('26390003')));
  await wait(50);
  t('niu-liste: abgeschaltet, Button in den Kursdetails bleibt', !!w.document.querySelector('#mpo-addons-niu-course-link'));
  delete store['niu_list_link']; delete store['niu_base']; delete store['courses_rows'];
};
