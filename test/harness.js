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

const state = { ok: true, last: '(Start)', count: 0 };
const t = (name, cond) => { state.last = name; state.count++; console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) state.ok = false; };
// Jeder Testteil beginnt mit leerem Speicher und ohne offene Seiten.
function reset() {
  Object.keys(store).forEach((k) => { delete store[k]; });
  windows.splice(0).forEach((w) => w.close());
}

module.exports = { load, store, wait, okJson, pages, code, t, state, reset };
