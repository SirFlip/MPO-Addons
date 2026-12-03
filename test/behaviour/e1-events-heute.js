// Verhaltenstests E1: Knopf „Heute“ in der Tagesauswahl der Event-Seite (modules/events-heute.js).
// Läuft über behaviour.js (allein: node behaviour.js e1); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, t } = h;
  const EV = '00000000-0000-4000-8000-0000000000e1';
  const OTHER = '00000000-0000-4000-8000-0000000000e2';
  const RPT_URL = 'https://portal.wrk.at/rpt/planning/event/detail/' + EV + '?dayId=x&tab=planner';
  const MPO_URL = 'https://portal.wrk.at/mpo/rpt/mpoevent/' + EV + '?day=x';
  const clock = { now: new Date(2026, 11, 3, 10, 0).getTime() };
  let w, minute;

  const two = (n) => (n < 10 ? '0' : '') + n;
  const dayText = (pos, ms) => { const d = new Date(ms);
    return 'Tag ' + pos + (pos < 10 ? ' ' : '') + ' - Xx ' + two(d.getDate()) + '.' + two(d.getMonth() + 1) + '.' + d.getFullYear(); };

  // Uhr fest, die Minutenprüfung von Hand: setInterval(…, 60000) wird nur gemerkt.
  // answers: Antworten der Portal-Abfragen (fetch und XMLHttpRequest) nach Adresse.
  function setup(answers) {
    return (win) => {
      win.Date.now = () => clock.now;
      const orig = win.setInterval.bind(win);
      minute = [];
      win.setInterval = (fn, ms) => { if (ms === 60000) { minute.push(fn); return 0; } return orig(fn, ms); };
      const answer = (url) => { const k = Object.keys(answers).find((a) => url.indexOf(a) >= 0); return k ? answers[k] : { maxInactiveInterval: 43200 }; };
      win.fetch = async (url) => { const body = JSON.stringify(answer(String(url)));
        return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(body), clone: () => ({ json: async () => JSON.parse(body) }) }; };
      function X() { this._on = {}; this.responseType = ''; this.status = 0; this.responseText = ''; }
      X.prototype.open = function (method, url) { this._url = url; };
      X.prototype.addEventListener = function (type, fn) { (this._on[type] = this._on[type] || []).push(fn); };
      X.prototype.removeEventListener = function (type, fn) { this._on[type] = (this._on[type] || []).filter((f) => f !== fn); };
      X.prototype.send = function () {
        setTimeout(() => { this.status = 200; this.responseText = JSON.stringify(answer(this._url));
          ['load', 'loadend'].forEach((type) => (this._on[type] || []).slice().forEach((fn) => fn.call(this))); }, 5);
      };
      win.XMLHttpRequest = X;
    };
  }
  const tick = () => minute.forEach((fn) => fn());

  // Attrappe des Auswahlfelds: Klick klappt die Liste der Subtage auf (in p-overlay, per aria-controls), Klick auf
  // einen Eintrag setzt den Text und klappt zu. Die Liste kennt die Subtage aus der Event-Antwort. lag: wie MPO meldet
  // das Feld nach dem Eintrag noch 300 ms aria-expanded="true"; ein Klick ins Feld in dieser Zeit öffnet dort die
  // Liste wieder (zählt als afterPick).
  function fakePicker(win, ev, lag) {
    const sel = win.document.querySelector('.justify-end p-select');
    const lab = sel.querySelector('.p-select-label');
    const st = { opens: 0, picks: [], afterPick: 0 };
    let picking = false;
    lab.setAttribute('aria-controls', 'pn-e1-list');
    sel.addEventListener('click', () => {
      if (picking) { st.afterPick++; return; }
      const open = win.document.getElementById('pn-e1-list');
      if (open) { open.remove(); lab.setAttribute('aria-expanded', 'false'); return; }
      st.opens++;
      const ul = win.document.createElement('ul'); ul.id = 'pn-e1-list';
      ev.days.forEach((d) => {
        const li = win.document.createElement('li'); li.setAttribute('role', 'option'); li.textContent = dayText(d.position, Date.parse(d.startTime));
        li.addEventListener('click', (e) => {
          e.stopPropagation(); st.picks.push(d.position); lab.textContent = li.textContent;
          const close = () => { picking = false; lab.setAttribute('aria-expanded', 'false'); ul.remove(); };
          if (lag) { picking = true; setTimeout(close, 300); } else close();
        });
        ul.appendChild(li);
      });
      sel.querySelector('p-overlay').appendChild(ul);
      lab.setAttribute('aria-expanded', 'true');
    });
    st.label = () => lab.textContent;
    st.sel = sel;
    return st;
  }
  const wrap = () => w.document.querySelector('.mpo-addons-today');
  const btn = () => wrap().querySelector('button');
  const state = () => { const b = wrap(); return b ? b.getAttribute('data-mpo-addons-state') + (btn().disabled ? '/gesperrt' : '/aktiv') + '|' + b.title : 'kein Knopf'; };
  const busy = () => w.document.documentElement.classList.contains('mpo-addons-today-busy');
  const xhrGet = (url) => { const x = new w.XMLHttpRequest(); x.open('GET', url); x.send(null); };

  // ---- RPT: Subtage über XMLHttpRequest mitgelesen ----------------------------------------------------------
  const ev = pages.eventResponse(EV, new Date(2026, 11, 1).getTime(), 5, 24); // 01.12. bis 05.12., je 00:00 bis 24:00
  w = load(RPT_URL, pages.rptEvent(dayText(1, new Date(2026, 11, 1).getTime())), null, setup({ ['/rpt/api/event/' + EV]: ev }));
  let fp = fakePicker(w, ev);
  await wait(50);
  t('heute: ein Knopf vor dem Zurück-Knopf, gesperrt solange die Subtage fehlen', w.document.querySelectorAll('.mpo-addons-today').length === 1 &&
    !!wrap().nextElementSibling.querySelector('.pi-chevron-left') && state() === 'unknown/gesperrt|Subtage werden geladen');
  xhrGet('/rpt/api/event/' + OTHER);
  await wait(50);
  t('heute: Antwort zu einem anderen Event ändert nichts', state().indexOf('unknown/') === 0);
  xhrGet('/rpt/api/event/' + EV);
  await wait(50);
  t('heute: mitgelesen, anderer Subtag ausgewählt: aktiv', state() === 'go/aktiv|Zum heutigen Subtag springen');
  btn().click();
  await wait(100);
  t('heute: Klick klappt die Auswahl unsichtbar auf', fp.opens === 1 && busy());
  await wait(900);
  t('heute: springt auf den heutigen Subtag („Tag 3“)', fp.picks.join() === '3' && /^Tag 3 /.test(fp.label()) && !busy() && !w.document.getElementById('pn-e1-list'));
  t('heute: danach gesperrt mit Tooltip', state() === 'here/gesperrt|Heute ist bereits ausgewählt');
  btn().click();
  await wait(600);
  t('heute: gesperrter Knopf klappt nichts auf', fp.opens === 1);

  clock.now = new Date(2026, 11, 4, 0, 30).getTime(); // nach Mitternacht
  tick();
  t('heute: nach Mitternacht ist ein anderer Subtag heute', state() === 'go/aktiv|Zum heutigen Subtag springen');
  clock.now = new Date(2027, 0, 2, 12, 0).getTime();
  tick();
  t('heute: nach dem Event gesperrt', state() === 'out/gesperrt|Heute gehört nicht zu diesem Event');
  clock.now = new Date(2026, 11, 3, 10, 0).getTime();
  tick();

  // Neurendern: Angular baut die Tagesauswahl neu auf, der Knopf ist danach genau einmal da und kennt die Subtage
  const box = w.document.querySelector('.justify-end .col-span-12');
  const fresh = box.cloneNode(true);
  fresh.querySelectorAll('.mpo-addons-today').forEach((e) => e.remove()); // das Portal kennt den Knopf nicht
  box.parentNode.replaceChild(fresh, box);
  await wait(50);
  t('heute: nach Neurendern genau ein Knopf, Zustand stimmt', w.document.querySelectorAll('.mpo-addons-today').length === 1 && state() === 'here/gesperrt|Heute ist bereits ausgewählt');

  // ---- Subtage von 07:00 bis 07:00: um 03:00 ist noch der Subtag des Vortags heute -----------------------------
  const ev7 = pages.eventResponse(EV, new Date(2026, 11, 1, 7).getTime(), 5, 24);
  clock.now = new Date(2026, 11, 3, 3, 0).getTime();
  w = load(RPT_URL, pages.rptEvent(dayText(2, new Date(2026, 11, 2).getTime())), null, setup({ ['/rpt/api/event/' + EV]: ev7 }));
  fakePicker(w, ev7);
  xhrGet('/rpt/api/event/' + EV);
  await wait(50);
  t('heute: Subtag ab 07:00, um 03:00 gilt der des Vortags (Subtag „Tag 2“)', state() === 'here/gesperrt|Heute ist bereits ausgewählt');
  clock.now = new Date(2026, 11, 3, 7, 0).getTime();
  tick();
  t('heute: ab 07:00 ist Subtag „Tag 3“ heute', state() === 'go/aktiv|Zum heutigen Subtag springen');

  // ---- MPO: Subtage über fetch mitgelesen ---------------------------------------------------------------------
  clock.now = new Date(2026, 11, 3, 10, 0).getTime();
  w = load(MPO_URL, pages.mpoEvent(dayText(5, new Date(2026, 11, 5).getTime())), null, setup({ ['/rpt/api/event/' + EV]: ev }));
  fp = fakePicker(w, ev, true);
  await w.fetch('/rpt/api/event/' + EV + '?personnelCapacityOnly=true');
  await wait(50);
  t('heute: MPO, mitgelesen über fetch: aktiv', state() === 'go/aktiv|Zum heutigen Subtag springen');
  btn().click();
  await wait(1000);
  t('heute: MPO, springt auf Subtag „Tag 3“ und klickt danach nicht mehr ins Auswahlfeld', fp.picks.join() === '3' && fp.afterPick === 0 &&
    state() === 'here/gesperrt|Heute ist bereits ausgewählt' && !busy() && !w.document.getElementById('pn-e1-list'));

  // ---- Rückweg: keine mitgelesene Antwort, die Liste im Auswahlfeld wird einmal gelesen ------------------------
  w = load(RPT_URL, pages.rptEvent(dayText(1, new Date(2026, 11, 1).getTime())), null, setup({}));
  fp = fakePicker(w, ev);
  await wait(1500);
  t('heute: ohne Antwort zunächst gesperrt', state().indexOf('unknown/') === 0 && fp.opens === 0);
  await wait(1500);
  t('heute: Liste gelesen, Auswahl wieder zu und sichtbar', fp.opens === 1 && fp.picks.length === 0 && !w.document.getElementById('pn-e1-list') && !busy());
  t('heute: Rückweg über das Kalenderdatum: aktiv', state() === 'go/aktiv|Zum heutigen Subtag springen');
  btn().click();
  await wait(1000);
  t('heute: Rückweg, springt auf Subtag „Tag 3“', fp.picks.join() === '3' && state() === 'here/gesperrt|Heute ist bereits ausgewählt');

  // ---- Antwort ohne erkennbare Subtage: unbekannt, nicht „gehört nicht zum Event“ -----------------------------
  w = load(RPT_URL, pages.rptEvent(dayText(1, new Date(2026, 11, 1).getTime())), null, setup({ ['/rpt/api/event/' + EV]: { id: EV, days: [] } }));
  fp = fakePicker(w, ev);
  await wait(50);
  xhrGet('/rpt/api/event/' + EV);
  await wait(50);
  t('heute: leere Subtage gelten als unbekannt', state() === 'unknown/gesperrt|Subtage werden geladen');

  // ---- Rückweg, während jemand die Liste selbst offen hat: nicht dazwischenfunken, später lesen --------------
  w = load(RPT_URL, pages.rptEvent(dayText(1, new Date(2026, 11, 1).getTime())), null, setup({}));
  fp = fakePicker(w, ev);
  await wait(1000);
  fp.sel.click(); // von Hand aufgeklappt
  await wait(1700);
  t('heute: von Hand offene Liste bleibt offen und sichtbar', fp.opens === 1 && !!w.document.getElementById('pn-e1-list') && !busy() &&
    state().indexOf('unknown/') === 0);
  fp.sel.click(); // von Hand zugeklappt
  await wait(3000);
  t('heute: danach liest der Rückweg die Liste', fp.opens === 2 && !w.document.getElementById('pn-e1-list') && state() === 'go/aktiv|Zum heutigen Subtag springen');

  // ---- Andere Seiten und Einstellung --------------------------------------------------------------------------
  w = load('https://portal.wrk.at/rpt/planning/event/list', pages.rptEvent('Tag 1 - Di 01.12.2026'), null, setup({}));
  await wait(50);
  t('heute: nur auf der Event-Seite', !wrap());
  store['events_today'] = 'false';
  w = load(RPT_URL, pages.rptEvent('Tag 1 - Di 01.12.2026'), null, setup({}));
  await wait(50);
  t('heute: Einstellung aus, kein Knopf', !wrap());
  delete store['events_today'];
};
