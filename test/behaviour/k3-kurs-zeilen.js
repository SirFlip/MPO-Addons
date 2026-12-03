// Verhaltenstests K3: Zeilen pro Seite in der Kursliste (modules/kurs-zeilen.js).
// Läuft über behaviour.js (allein: node behaviour.js k3); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, code, t } = h;
  let w;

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
  const ksInput = () => w.document.querySelector('.mpo-addons-ks-input'); // Suchfeld der Live-Suche (K2)

  delete store['courses_rows']; // Standard: 20
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList()));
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
  w = load('https://portal.wrk.at/mpo/training/mycourses', pages.mpo(pages.courseList().replace(' p-disabled', '')));
  fs2 = fakeSelect(w);
  await wait(1200);
  t('kurs-zeilen: eingestellter Wert 100 auf „Meine Kurse“', fs2.label() === '100' && fs2.opens === 1);
  store['courses_rows'] = '"0"';
  w = load('https://portal.wrk.at/mpo/training/courses', pages.mpo(pages.courseList().replace(' p-disabled', '')));
  fs2 = fakeSelect(w);
  await wait(700);
  t('kurs-zeilen: Portal-Standard lässt die Auswahl in Ruhe', fs2.opens === 0 && fs2.label() === '10');
  delete store['courses_rows'];
};
