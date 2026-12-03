// Gemeinsamer Rahmen der Verhaltenstests: lädt das gebaute Userscript in eine nachgebaute Portal-Seite (jsdom),
// stellt den GM-Speicher und fetch als Attrappen und zählt die Prüfungen. Die Prüfungen selbst stehen je Funktion
// in behaviour/<id>-<modul>.js; behaviour.js lässt sie laufen.
process.on('unhandledRejection', () => { /* Netzwerk-Rejections in jsdom */ });
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const code = fs.readFileSync(__dirname + '/build-test.user.js', 'utf8');
const pages = require('./fixtures/pages.js');

const store = {};   // simuliert den GM-Speicher über mehrere „Seiten“ eines Testteils hinweg
const windows = []; // alle geladenen Seiten, werden nach jedem Testteil geschlossen
const okJson = (body) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body, text: async () => '' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Eine Portal-Seite laden und das Script darin starten. fetchImpl ersetzt fetch der Seite (Standard: beantwortet
// alles wie die Session-API); setup(w) läuft vor dem Script, etwa um XMLHttpRequest durch eine Attrappe zu ersetzen.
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
  windows.push(w);
  return w;
}

// Nachbau einer PrimeNG-Auswahl (p-select), wie MPO.selectOption sie bedient. Klick klappt die Liste auf (Liste über
// aria-controls am Label zu finden, in div.p-select-overlay), Klick auf einen Eintrag setzt den Text des Labels und
// klappt zu. Deaktiviert (Klasse p-disabled) nimmt sie keinen Klick an. entries: Texte der Einträge, als Array oder
// Funktion, die beim Aufklappen gefragt wird. Live gesehene Eigenheiten (siehe src/core/select.js) als opts:
//   outside: die Liste hängt am body statt in p-overlay der Auswahl (RPT, Blätterleiste in MPO)
//   lag:     nach einem Eintrag bleibt die Liste noch 300 ms, aria-expanded bleibt "true" (MPO); ein Klick in die
//            Auswahl in dieser Zeit würde sie dort wieder öffnen und zählt als afterPick
// Rückgabe: { sel, opens, picks (Texte), afterPick, label() }.
let fakeIds = 0;
function fakeSelect(win, sel, entries, opts) {
  opts = opts || {};
  const doc = win.document;
  const lab = sel.querySelector('.p-select-label');
  const listId = lab.getAttribute('aria-controls') || 'pn-fake-' + (++fakeIds) + '_list';
  lab.setAttribute('aria-controls', listId);
  const st = { sel, opens: 0, picks: [], afterPick: 0, label: () => lab.textContent };
  let picking = false;
  sel.addEventListener('click', () => {
    if (sel.classList.contains('p-disabled')) return;
    if (picking) { st.afterPick++; return; }
    const open = doc.getElementById(listId);
    if (open) { open.closest('.p-select-overlay').remove(); lab.setAttribute('aria-expanded', 'false'); return; }
    st.opens++;
    const overlay = doc.createElement('div'); overlay.className = 'p-select-overlay';
    const ul = doc.createElement('ul'); ul.id = listId; ul.setAttribute('role', 'listbox');
    (typeof entries === 'function' ? entries() : entries).forEach((text) => {
      const li = doc.createElement('li'); li.setAttribute('role', 'option'); li.textContent = text;
      li.addEventListener('click', (e) => {
        e.stopPropagation(); st.picks.push(text); lab.textContent = text;
        const close = () => { picking = false; lab.setAttribute('aria-expanded', 'false'); overlay.remove(); };
        if (opts.lag) { picking = true; setTimeout(close, 300); } else close();
      });
      ul.appendChild(li);
    });
    overlay.appendChild(ul);
    (opts.outside ? doc.body : (sel.querySelector('p-overlay') || sel)).appendChild(overlay);
    lab.setAttribute('aria-expanded', 'true');
  });
  return st;
}

const state = { ok: true, last: '(Start)', count: 0 };
const t = (name, cond) => { state.last = name; state.count++; console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) state.ok = false; };
// Jeder Testteil beginnt mit leerem Speicher und ohne offene Seiten.
function reset() {
  Object.keys(store).forEach((k) => { delete store[k]; });
  windows.splice(0).forEach((w) => w.close());
}

module.exports = { load, store, wait, okJson, pages, code, t, state, reset, fakeSelect };
