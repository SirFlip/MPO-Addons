// Verhaltenstests K1: Button „Im NIU öffnen“ (modules/niu-kurslink.js).
// Läuft über behaviour.js (allein: node behaviour.js k1); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, code, t } = h;
  let w;

  // ---- Modul K1: NIU-Kurslink ------------------------------------------------
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]));
  await wait(50);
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
  w = load('https://portal.wrk.at/mpo/training/coursedetails?id=26390003', pages.mpo(pages.courseDetailsHtml('26390003')));
  await wait(50);
  a = w.document.querySelector('#mpo-addons-niu-course-link');
  t('niu-link: interne Adresse aus den Einstellungen', !!a && a.href === 'http://niu/Kripo/Kufer/CourseDetail.aspx?CourseID=26390003');
  store['niu_link'] = 'false';
  w = load('https://portal.wrk.at/mpo/training/coursedetails?id=26390003', pages.mpo(pages.courseDetailsHtml('26390003')));
  await wait(50);
  t('niu-link: abgeschaltet', !w.document.querySelector('#mpo-addons-niu-course-link'));
  delete store['niu_link']; delete store['niu_base'];
};
