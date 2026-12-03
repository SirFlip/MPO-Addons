// ==UserScript==
// @name         MPO-Addons
// @namespace    mpo.hannes
// @version      0.6.0
// @description  Erweiterungen für das Portal des Wiener Roten Kreuzes (portal.wrk.at).
// @author       Hannes
// @license      MIT
// @homepageURL  https://github.com/SirFlip/MPO-Addons
// @supportURL   https://github.com/SirFlip/MPO-Addons/issues
// @updateURL    https://github.com/SirFlip/MPO-Addons/releases/latest/download/mpo-addons.meta.js
// @downloadURL  https://github.com/SirFlip/MPO-Addons/releases/latest/download/mpo-addons.user.js
// @match        https://portal.wrk.at/*
// @run-at       document-end
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// AUTOMATISCH ERZEUGT von build.py - nicht von Hand ändern, sondern die
// Quellen in src/ anpassen und neu bauen. Lizenz: MIT, siehe LICENSE im Repo.
// Eingebettete Bibliotheken unterliegen ihren jeweiligen Lizenzen (Header bleiben erhalten).

(function () {
// kein 'use strict': eingebettete Bibliotheken würden es erben
var __VERSION = "0.6.0";
var __TEST = false;
var __RES = {

};

// ===== core/util.js =====
// Kern: Log, DOM-Helfer, URL-Beobachtung (SPA), Ressourcen, API-Aufrufe.
// Liegt immer im Scope; Module greifen über das MPO-Objekt darauf zu.
var MPO = (function () {
  var LOG = '[MPO-Addons] ';
  var BASE = location.origin;
  var slice = Array.prototype.slice;

  function log() { console.log.apply(console, [LOG].concat(slice.call(arguments))); }
  function warn() { console.warn.apply(console, [LOG].concat(slice.call(arguments))); }
  function error() { console.error.apply(console, [LOG].concat(slice.call(arguments))); }

  // ---- Ressourcen und CSS ----------------------------------------------------
  function res(path) {
    var p = String(path).replace(/^\/+/, '');
    if (!Object.prototype.hasOwnProperty.call(__RES, p)) { warn('Ressource nicht eingebettet: ' + p); return ''; }
    return __RES[p];
  }

  function addStyle(css) {
    if (!css) return;
    try {
      if (typeof GM_addStyle === 'function') { GM_addStyle(css); return; }
      if (typeof GM === 'object' && GM && typeof GM.addStyle === 'function') { GM.addStyle(css); return; }
    } catch (e) { /* Fallback unten */ }
    var s = document.createElement('style');
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  // ---- DOM-Helfer ------------------------------------------------------------
  // el('button', { class: 'x', title: 't', onclick: fn, style: 'color:red', data: { id: 1 } }, ['Text', node])
  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'data') Object.keys(v).forEach(function (d) { e.dataset[d] = v[d]; });
      else if (k.indexOf('on') === 0 && typeof v === 'function') e.addEventListener(k.substring(2), v);
      else if (v === true) e.setAttribute(k, '');
      else e.setAttribute(k, v);
    });
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  // Wartet, bis ein Element da ist (z. B. nachdem Angular gerendert hat).
  // Ergebnis: Promise mit dem Element, bei Timeout mit null.
  function waitFor(selector, opts) {
    opts = opts || {};
    var root = opts.root || document;
    var timeout = opts.timeout === undefined ? 10000 : opts.timeout;
    return new Promise(function (resolve) {
      var found = root.querySelector(selector);
      if (found) return resolve(found);
      var timer = null;
      var mo = new MutationObserver(function () {
        var e = root.querySelector(selector);
        if (!e) return;
        mo.disconnect(); if (timer) clearTimeout(timer);
        resolve(e);
      });
      mo.observe(root === document ? document.documentElement : root, { childList: true, subtree: true });
      if (timeout > 0) timer = setTimeout(function () { mo.disconnect(); resolve(null); }, timeout);
    });
  }

  // Ruft cb(element) für jedes Element auf, das jetzt oder später zum Selektor passt (je Element einmal).
  // Gibt eine Funktion zurück, die die Beobachtung beendet.
  function observe(selector, cb, opts) {
    opts = opts || {};
    var root = opts.root || document;
    var seen = new WeakSet();
    function handle(e) {
      if (seen.has(e)) return;
      seen.add(e);
      try { cb(e); } catch (err) { error('observe(' + selector + ')', err); }
    }
    function scan(node) {
      if (!node || node.nodeType !== 1) return;
      if (node.matches && node.matches(selector)) handle(node);
      if (node.querySelectorAll) slice.call(node.querySelectorAll(selector)).forEach(handle);
    }
    scan(root === document ? document.documentElement : root);
    var mo = new MutationObserver(function (records) {
      records.forEach(function (r) { slice.call(r.addedNodes).forEach(scan); });
    });
    mo.observe(root === document ? document.documentElement : root, { childList: true, subtree: true });
    return function () { mo.disconnect(); };
  }

  // ---- URL-Beobachtung (Angular-Router wechselt die URL ohne Neuladen) ---------
  // Absichtlich per Abfrage statt Patch von history.pushState: funktioniert in jeder
  // Userscript-Sandbox (Tampermonkey, Violentmonkey, Userscripts auf iOS) gleich.
  var urlListeners = [];
  var lastUrl = location.href;
  function checkUrl() {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    urlListeners.forEach(function (fn) {
      try { fn(lastUrl); } catch (err) { error('route()', err); }
    });
  }
  setInterval(checkUrl, 250);
  window.addEventListener('popstate', checkUrl);
  window.addEventListener('hashchange', checkUrl);

  // route(fn): fn(url) sofort und bei jedem URL-Wechsel. Rückgabe: Abmelde-Funktion.
  function route(fn) {
    urlListeners.push(fn);
    try { fn(location.href); } catch (err) { error('route()', err); }
    return function () { var i = urlListeners.indexOf(fn); if (i >= 0) urlListeners.splice(i, 1); };
  }

  // ---- API (gleicher Origin, Session-Cookie wird mitgeschickt) -----------------
  // api('/mpo/api/servicegateway/user') -> Promise mit JSON. opts wie bei fetch (method, body als Objekt, headers).
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', credentials: 'same-origin', headers: Object.assign({ 'Accept': 'application/json' }, opts.headers || {}) };
    if (opts.body !== undefined) {
      init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
      if (!init.headers['Content-Type']) init.headers['Content-Type'] = 'application/json';
    }
    var url = /^https?:/.test(path) ? path : BASE + path;
    return fetch(url, init).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' bei ' + url);
      var ct = r.headers.get('content-type') || '';
      return ct.indexOf('json') >= 0 ? r.json() : r.text();
    });
  }

  return {
    version: __VERSION,
    base: BASE,
    settingsUrl: BASE + '/login/#mpo-addons-settings',
    log: log, warn: warn, error: error,
    res: res, addStyle: addStyle,
    el: el, waitFor: waitFor, observe: observe,
    route: route,
    api: api
  };
})();


// ===== core/readalong.js =====
// Kern: Mitlesen. Antworten verwenden, die das Portal für sich selbst abgerufen hat, ohne selbst abzufragen und
// ohne etwas zu verändern. MPO fragt über fetch ab, das RPT über XMLHttpRequest; darum werden beide umhüllt, und
// zwar die der Seite (aus der Sandbox des Userscript-Managers über unsafeWindow, in Firefox per exportFunction).
// Angular greift erst bei der Abfrage darauf zu: Die Hülle wirkt auch, wenn sie nach dem Start der App kommt.
// Abfragen, die vorher abgeschickt wurden, sieht sie nicht.
//
// MPO.readAlong(reader) -> Funktion, die das Mitlesen wieder beendet.
//   reader(url, method) läuft bei jeder Abfrage der Seite (method in Großbuchstaben). Gibt er eine Funktion zurück,
//   bekommt diese später genau einmal die Antwort als JSON (eigene Kopie) oder null, wenn die Abfrage scheitert,
//   abgebrochen wird oder kein JSON liefert.
// Die Hüllen stehen nur, solange jemand mitliest. Hat inzwischen ein anderes Script fetch oder XMLHttpRequest
// umhüllt, bleiben sie stehen und tun ohne reader nichts.
MPO.readAlong = (function () {
  var pw = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  var readers = [];
  var fetchHook = null;     // { orig, tap }
  var xhrHook = null;       // { proto, open, send, tapOpen, tapSend }
  var opened = new WeakMap();  // XMLHttpRequest -> { url, method } aus open()
  var pending = new WeakMap(); // XMLHttpRequest -> Funktion, die die laufende Abfrage für die reader abschließt

  // Firefox: Funktionen aus der Sandbox müssen der Seite ausdrücklich übergeben werden.
  function share(fn) { return typeof exportFunction === 'function' ? exportFunction(fn, pw) : fn; }

  function interested(url, method) {
    var done = [];
    method = String(method || 'GET').toUpperCase();
    readers.slice().forEach(function (reader) {
      try { var fn = reader(url, method); if (typeof fn === 'function') done.push(fn); }
      catch (err) { MPO.error('readAlong()', err); }
    });
    return done;
  }
  function deliver(done, data) {
    done.forEach(function (fn) {
      try { fn(data); } catch (err) { MPO.error('readAlong()', err); }
    });
  }

  function hookFetch() {
    var orig = pw.fetch;
    if (typeof orig !== 'function') return;
    var tap = share(function (input, init) {
      var p = orig.apply(pw, arguments);
      try {
        var done = interested(typeof input === 'string' ? input : String((input && input.url) || input || ''),
          (init && init.method) || (input && input.method));
        if (done.length) {
          p.then(function (r) { return r && r.ok ? r.clone().json() : null; })
            .then(function (data) { deliver(done, data); }, function () { deliver(done, null); });
        }
      } catch (err) { MPO.warn('Mitlesen: Antwort konnte nicht gelesen werden', err); }
      return p;
    });
    pw.fetch = tap;
    fetchHook = { orig: orig, tap: tap };
  }

  function xhrJson(x) {
    try {
      if (!(x.status >= 200 && x.status < 300)) return null;
      if (x.responseType === 'json') return JSON.parse(JSON.stringify(x.response)); // nicht das Objekt der Seite weitergeben
      if (x.responseType === '' || x.responseType === 'text') return JSON.parse(x.responseText);
    } catch (err) { /* kein JSON */ }
    return null;
  }
  function hookXhr() {
    var proto = pw.XMLHttpRequest && pw.XMLHttpRequest.prototype;
    if (!proto) return;
    proto = proto.wrappedJSObject || proto; // Firefox: das Objekt der Seite, nicht die Sicht der Sandbox darauf
    var open = proto.open, send = proto.send;
    if (typeof open !== 'function' || typeof send !== 'function') return;
    var tapOpen = share(function (method, url) {
      try {
        var x = this, unfinished = pending.get(x);
        if (unfinished) unfinished(null); // neu geöffnet, bevor die alte Abfrage fertig war: die endet ohne loadend
        opened.set(x, { url: String(url), method: method });
      } catch (err) { /* dann wird diese Abfrage nicht mitgelesen */ }
      return open.apply(this, arguments);
    });
    var tapSend = share(function () {
      var x = this, finish = null;
      try {
        var req = opened.get(x), done = req ? interested(req.url, req.method) : [];
        if (done.length) {
          // Jede Abfrage wird genau einmal abgeschlossen: mit loadend (kommt auch nach Fehler und Abbruch), beim
          // erneuten open() oder wenn send() selbst wirft.
          var onEnd = function () { finish(xhrJson(x)); };
          finish = function (data) {
            if (pending.get(x) !== finish) return;
            pending['delete'](x);
            x.removeEventListener('loadend', onEnd);
            deliver(done, data);
          };
          pending.set(x, finish);
          x.addEventListener('loadend', onEnd);
        }
      } catch (err) { MPO.warn('Mitlesen: Antwort konnte nicht gelesen werden', err); }
      try { return send.apply(x, arguments); }
      catch (err) { if (finish) finish(null); throw err; }
    });
    proto.open = tapOpen;
    proto.send = tapSend;
    xhrHook = { proto: proto, open: open, send: send, tapOpen: tapOpen, tapSend: tapSend };
  }

  function install() {
    if (!fetchHook) {
      try { hookFetch(); } catch (err) { MPO.warn('Mitlesen: fetch der Seite nicht erreichbar', err); }
    }
    if (!xhrHook) {
      try { hookXhr(); } catch (err) { MPO.warn('Mitlesen: XMLHttpRequest der Seite nicht erreichbar', err); }
    }
  }
  // Nur abnehmen, was noch obenauf liegt; sonst würde die Hülle eines anderen Scripts mit entfernt.
  function uninstall() {
    try {
      if (fetchHook && pw.fetch === fetchHook.tap) { pw.fetch = fetchHook.orig; fetchHook = null; }
    } catch (err) { /* Hülle bleibt wirkungslos stehen */ }
    try {
      if (xhrHook && xhrHook.proto.open === xhrHook.tapOpen && xhrHook.proto.send === xhrHook.tapSend) {
        xhrHook.proto.open = xhrHook.open;
        xhrHook.proto.send = xhrHook.send;
        xhrHook = null;
      }
    } catch (err) { /* Hülle bleibt wirkungslos stehen */ }
  }

  return function readAlong(reader) {
    readers.push(reader);
    install();
    return function stop() {
      var i = readers.indexOf(reader);
      if (i >= 0) readers.splice(i, 1);
      if (!readers.length) uninstall();
    };
  };
})();


// ===== core/select.js =====
// Kern: eine PrimeNG-Auswahl (p-select) des Portals unsichtbar bedienen, wie man es von Hand täte: aufklappen,
// nach der Einblend-Animation einen Eintrag anklicken oder nur die Einträge lesen, wieder zuklappen.
//
// MPO.selectOption(sel, choose, opts) -> true, wenn gestartet; false, wenn die Auswahl gerade belegt ist (von Hand
//   aufgeklappt oder ein anderer Lauf).
//   choose(options) läuft nach der Animation mit den Einträgen ([role="option"]). Gibt es einen davon zurück, wird
//   er angeklickt; sonst klappt die Auswahl wieder zu.
//   opts.onPick()    läuft unmittelbar vor dem Klick auf den Eintrag (K3: Scroll-Position festhalten).
//   opts.done(hit)   läuft am Ende, wenn die Liste weg und die Auswahl wieder sichtbar ist; hit = angeklickter
//                    Eintrag oder null.
//
// Am Live-System ausgemessen (PrimeNG mit p-motion, K3 2026-11-30, E1 2026-12-03), darum der Ablauf:
// - Beim Aufklappen setzt PrimeNG den Fokus in die Auswahl, der Browser scrollt dabei zu ihr hin. Liegt der Fokus
//   schon dort (vorher selbst gesetzt, mit preventScroll), bleibt die Seite stehen. Am Ende geht er zurück.
// - Die Einträge hängen nicht verlässlich unterhalb von p-select (im RPT nicht, in MPO schon); die Liste ist über
//   aria-controls am Label zu finden.
// - Ein Klick auf einen Eintrag während der Einblend-Animation (300 ms) stellt zwar um, lässt die Auswahl aber im
//   Zustand „aufgeklappt“ zurück. Darum erst nach der Animation klicken.
// - Nach einem Eintrag meldet MPO noch kurz aria-expanded="true": Ein Klick zum Zuklappen würde die Liste dann
//   wieder öffnen. Darum nach einem Eintrag nicht mehr klicken.
// - Lädt das Portal nach dem Eintrag Daten nach, blendet es die Liste erst danach aus (E1: über 1 s). Die Liste
//   bleibt so lange unsichtbar (Klasse an <html>, Regel in css/base.css), höchstens RELEASE_MAX.
MPO.selectOption = (function () {
  var BUSY = 'mpo-addons-select-busy';
  var ANIMATION_MS = 400; // Animation des Portals (300 ms) plus Reserve
  var RELEASE_MAX = 5000;

  function labelOf(sel) { return sel.querySelector('.p-select-label'); }
  function optionsOf(sel, lab) {
    var id = lab.getAttribute('aria-controls');
    var list = id ? document.getElementById(id) : null;
    var found = list ? list.querySelectorAll('[role="option"]') : [];
    return found.length ? found : sel.querySelectorAll('[role="option"]');
  }

  return function selectOption(sel, choose, opts) {
    opts = opts || {};
    var lab = labelOf(sel), root = document.documentElement;
    if (!lab || root.classList.contains(BUSY) || lab.getAttribute('aria-expanded') === 'true') return false;
    var focused = document.activeElement, tries = 0, overlay = null;
    function expanded() { return lab.getAttribute('aria-expanded') === 'true'; }
    function gone() { return !(overlay && root.contains(overlay)) && !optionsOf(sel, lab).length; }

    function finish(hit) {
      if (!hit && expanded()) sel.click();
      var waited = 0;
      setTimeout(function release() { // erst die Ausblend-Animation, dann warten, bis die Liste weg ist
        if (!gone() && (waited += 50) < RELEASE_MAX) { setTimeout(release, 50); return; }
        root.classList.remove(BUSY);
        if (document.activeElement === lab) {
          if (focused && focused !== document.body && focused.focus && root.contains(focused)) focused.focus({ preventScroll: true });
          else lab.blur();
        }
        if (opts.done) {
          try { opts.done(hit); } catch (err) { MPO.error('selectOption()', err); }
        }
      }, ANIMATION_MS);
    }
    function pick() {
      var hit = null;
      try { hit = choose(optionsOf(sel, lab)) || null; } catch (err) { MPO.error('selectOption()', err); }
      if (hit) {
        if (opts.onPick) opts.onPick();
        hit.click();
      }
      finish(hit);
    }
    function waitOpen() {
      var found = optionsOf(sel, lab);
      if (found.length) {
        overlay = found[0].closest('.p-select-overlay') || found[0].parentNode;
        setTimeout(pick, ANIMATION_MS);
        return;
      }
      if (++tries > 60) { finish(null); return; }
      setTimeout(waitOpen, 25);
    }

    root.classList.add(BUSY);
    lab.focus({ preventScroll: true });
    sel.click();
    waitOpen();
    return true;
  };
})();


// ===== core/store.js =====
// Persistenter Speicher: GM.getValue/setValue (Tampermonkey, Violentmonkey, Userscripts),
// Fallback GM_getValue/GM_setValue, Fallback localStorage. Werte werden als JSON abgelegt.
MPO.store = (function () {
  var PFX = 'mpo-addons:';
  var gm4 = (typeof GM === 'object' && GM && typeof GM.getValue === 'function' && typeof GM.setValue === 'function');
  var gm3 = (typeof GM_getValue === 'function' && typeof GM_setValue === 'function');

  function decode(raw) {
    if (typeof raw !== 'string') return raw; // undefined oder bereits ein Wert
    try { return JSON.parse(raw); } catch (e) { return raw; }
  }

  // get(key[, def]) -> Promise mit Wert oder def
  function get(key, def) {
    var p;
    try {
      if (gm4) p = Promise.resolve(GM.getValue(key)).then(decode);
      else if (gm3) p = Promise.resolve(decode(GM_getValue(key)));
      else { var v = localStorage.getItem(PFX + key); p = Promise.resolve(v === null ? undefined : decode(v)); }
    } catch (e) {
      MPO.warn('Storage lesen fehlgeschlagen', key, e);
      p = Promise.resolve(undefined);
    }
    return p.then(function (v) { return v === undefined ? def : v; });
  }

  function set(key, value) {
    var raw = JSON.stringify(value);
    try {
      if (gm4) return Promise.resolve(GM.setValue(key, raw));
      if (gm3) { GM_setValue(key, raw); return Promise.resolve(); }
      localStorage.setItem(PFX + key, raw);
    } catch (e) {
      MPO.warn('Storage schreiben fehlgeschlagen', key, e);
    }
    return Promise.resolve();
  }

  function remove(key) {
    try {
      if (gm4 && typeof GM.deleteValue === 'function') return Promise.resolve(GM.deleteValue(key));
      if (gm3 && typeof GM_deleteValue === 'function') { GM_deleteValue(key); return Promise.resolve(); }
      if (!gm4 && !gm3) localStorage.removeItem(PFX + key);
      else return set(key, undefined);
    } catch (e) {
      MPO.warn('Storage löschen fehlgeschlagen', key, e);
    }
    return Promise.resolve();
  }

  return { get: get, set: set, remove: remove, backend: gm4 ? 'GM.*' : (gm3 ? 'GM_*' : 'localStorage') };
})();


// ===== core/settings.js =====
// Einstellungen: Die Felder stehen zentral in core/fields.js (MPO.settings.define), der
// Einstellungsdialog wird daraus als Overlay auf jeder Portal-Seite gerendert.
// Öffnen: Tampermonkey-Menü, Abzeichen unten rechts oder <Portal>/login/#mpo-addons-settings.
MPO.settings = (function () {
  var fields = [];
  var byKey = {};
  var ID = 'mpo-addons-settings';
  var cssDone = false;

  var CSS = [
    '#' + ID + '{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:4vh 1em;font:14px/1.4 "Segoe UI",Roboto,Arial,sans-serif;color:#222}',
    '#' + ID + ' .mpo-box{background:#fff;border-top:4px solid #bb0000;max-width:640px;width:100%;padding:1.5em 2em;box-shadow:0 4px 24px rgba(0,0,0,.35);border-radius:0 0 6px 6px}',
    '#' + ID + ' h2{margin:0 0 .5em;font-size:1.4em}',
    '#' + ID + ' h4{margin:1.4em 0 .4em;font-size:1em;border-bottom:1px solid #ddd;padding-bottom:.2em}',
    '#' + ID + ' label.mpo-row{display:block;margin:.35em 0;cursor:pointer}',
    '#' + ID + ' label.mpo-row input[type=checkbox]{margin-right:.5em;vertical-align:middle}',
    '#' + ID + ' label.mpo-row select,#' + ID + ' label.mpo-row input[type=text],#' + ID + ' label.mpo-row input[type=number]{display:block;margin:.2em 0 .1em;padding:.3em;min-width:12em;max-width:100%}',
    '#' + ID + ' .mpo-hint{color:#666;font-size:.9em;margin:.1em 0 0 0}',
    '#' + ID + ' .mpo-actions{margin-top:2em;display:flex;align-items:center;gap:1em;flex-wrap:wrap}',
    '#' + ID + ' button{padding:.5em 1.4em;border:0;cursor:pointer;font-size:14px;border-radius:3px}',
    '#' + ID + ' button.mpo-save{background:#bb0000;color:#fff}',
    '#' + ID + ' button.mpo-close{background:#eee;color:#222}',
    '#' + ID + ' .mpo-status{color:#2a7a2a}',
    '#' + ID + ' .mpo-foot{margin-top:2em;font-size:11px;color:#777}'
  ].join('\n');

  // define({ key, type: 'checkbox'|'select'|'text'|'number', def, group, label, hint, options: [{value,text}] })
  function define(f) {
    if (!f || !f.key) throw new Error('settings.define: key fehlt');
    if (byKey[f.key]) return byKey[f.key];
    f = Object.assign({ type: 'checkbox', group: 'Allgemein', label: f.key }, f);
    fields.push(f);
    byKey[f.key] = f;
    return f;
  }

  function get(key) {
    var f = byKey[key];
    return MPO.store.get(key, f ? f.def : undefined);
  }

  function set(key, value) { return MPO.store.set(key, value); }

  function getAll() {
    return Promise.all(fields.map(function (f) { return get(f.key); })).then(function (vals) {
      var out = {};
      fields.forEach(function (f, i) { out[f.key] = vals[i]; });
      return out;
    });
  }

  function close() {
    var o = document.getElementById(ID);
    if (o) o.parentNode.removeChild(o);
    if (location.hash === '#' + ID) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    }
  }

  function open() {
    if (document.getElementById(ID)) return;
    if (!cssDone) { MPO.addStyle(CSS); cssDone = true; }
    var el = MPO.el;

    var inputs = {};
    var box = el('div', { class: 'mpo-box', role: 'dialog', 'aria-label': 'MPO-Addons Einstellungen' }, [
      el('h2', { text: 'MPO-Addons – Einstellungen' })
    ]);

    var groups = [];
    fields.forEach(function (f) { if (groups.indexOf(f.group) < 0) groups.push(f.group); });
    if (!fields.length) box.appendChild(el('p', { text: 'Keine Einstellungen vorhanden.' }));
    groups.forEach(function (g) {
      box.appendChild(el('h4', { text: g }));
      fields.filter(function (f) { return f.group === g; }).forEach(function (f) {
        var input;
        if (f.type === 'select') {
          input = el('select', {}, (f.options || []).map(function (o) { return el('option', { value: o.value, text: o.text }); }));
        } else {
          input = el('input', { type: f.type });
        }
        input.dataset.key = f.key;
        inputs[f.key] = input;
        var row = el('label', { class: 'mpo-row' });
        if (f.type === 'checkbox') { row.appendChild(input); row.appendChild(document.createTextNode(f.label)); }
        else { row.appendChild(document.createTextNode(f.label)); row.appendChild(input); }
        if (f.hint) row.appendChild(el('div', { class: 'mpo-hint', text: f.hint }));
        box.appendChild(row);
      });
    });

    var status = el('span', { class: 'mpo-status' });
    var save = el('button', { class: 'mpo-save', text: 'Speichern', onclick: function () {
      var all = fields.map(function (f) {
        var i = inputs[f.key], v;
        if (f.type === 'checkbox') v = i.checked;
        else if (f.type === 'number') v = i.value === '' ? f.def : Number(i.value);
        else v = i.value.trim();
        return set(f.key, v);
      });
      Promise.all(all).then(function () {
        status.textContent = 'Gespeichert. Offene Portal-Seiten neu laden.';
        setTimeout(function () { status.textContent = ''; }, 3000);
      });
    } });
    var closeBtn = el('button', { class: 'mpo-close', text: 'Schließen', onclick: close });
    box.appendChild(el('div', { class: 'mpo-actions' }, [save, closeBtn, status]));
    box.appendChild(el('p', { class: 'mpo-foot', text: 'MPO-Addons ' + MPO.version + ' · Speicher: ' + MPO.store.backend +
      ' · Einstellungen gelten für alle Seiten unter ' + MPO.base.replace(/^https?:\/\//, '') + '.' }));

    var overlay = el('div', { id: ID, onclick: function (ev) { if (ev.target === overlay) close(); } }, [box]);
    document.body.appendChild(overlay);

    getAll().then(function (vals) {
      fields.forEach(function (f) {
        var i = inputs[f.key];
        if (f.type === 'checkbox') i.checked = !!vals[f.key];
        else i.value = vals[f.key] === undefined || vals[f.key] === null ? '' : String(vals[f.key]);
      });
    });
  }

  return { define: define, get: get, set: set, getAll: getAll, open: open, close: close,
    fields: function () { return fields.slice(); }, id: ID };
})();


// ===== core/fields.js =====
// Alle Einstellungen an einem Ort. Liegt im Kern, damit der Dialog auf jeder Seite
// vollständig ist, auch wenn das zugehörige Modul dort nicht läuft.
// Reihenfolge = Reihenfolge im Dialog. group bündelt Felder unter einer Überschrift.
// Wer ein Modul ergänzt: Feld hier eintragen, im Modul mit MPO.settings.get(key) lesen.
[
  // A0 Abzeichen – modules/badge.js
  { key: 'core_badge', type: 'checkbox', def: true, group: 'Allgemein',
    label: 'Abzeichen „MPO+“ unten rechts anzeigen',
    hint: 'Klick darauf öffnet diese Einstellungen. Ohne Abzeichen: Tampermonkey-Menü, Kopfzeile des Login-Portals oder ' + MPO.settingsUrl },

  // A1 Sitzung – modules/session.js
  { key: 'session_extend', type: 'checkbox', def: true, group: 'Sitzung',
    label: 'Sitzungsdauer automatisch anheben',
    hint: 'Setzt beim Öffnen einer Portal-Seite die Zeit bis zur automatischen Abmeldung auf den Wert unten, falls sie kürzer ist.' },
  { key: 'session_target', type: 'select', def: '43200', group: 'Sitzung',
    label: 'Abmelden nach Inaktivität von mindestens',
    options: [
      { value: '1800', text: '30 Minuten' },
      { value: '3600', text: '1 Stunde' },
      { value: '21600', text: '6 Stunden' },
      { value: '43200', text: '12 Stunden' }
    ] },

  // K1 NIU-Kurslink – modules/niu-kurslink.js
  { key: 'niu_link', type: 'checkbox', def: true, group: 'Kurse',
    label: 'Button „Im NIU öffnen“ in den Kursdetails' },
  // K4 NIU-Symbol in der Kursliste – modules/niu-kurslink.js
  { key: 'niu_list_link', type: 'checkbox', def: true, group: 'Kurse',
    label: 'NIU-Symbol hinter der Kursnummer in der Kursliste' },
  { key: 'niu_base', type: 'select', def: 'https://niu.wrk.at', group: 'Kurse',
    label: 'NIU-Adresse für den Link',
    options: [
      { value: 'https://niu.wrk.at', text: 'https://niu.wrk.at (extern)' },
      { value: 'http://niu', text: 'http://niu (intern)' }
    ] },

  // K2 Live-Suche – modules/kurs-suche.js
  { key: 'courses_search', type: 'checkbox', def: true, group: 'Kurse',
    label: 'Suchfeld über der Kursliste („Kurse suchen“, „Meine Kurse“)',
    hint: 'Filtert beim Tippen alle geladenen Kurse nach Titel, Untertitel, Beschreibung und Nummer, über alle Listenseiten hinweg.' },

  // K3 Zeilen pro Seite – modules/kurs-zeilen.js
  { key: 'courses_rows', type: 'select', def: '20', group: 'Kurse',
    label: 'Zeilen pro Seite in der Kursliste',
    options: [
      { value: '0', text: 'Portal-Standard (10)' },
      { value: '20', text: '20' },
      { value: '50', text: '50' },
      { value: '100', text: '100' }
    ] },

  // D1 Statistik – modules/dienste-statistik.js
  { key: 'duties_stats_hide_empty', type: 'checkbox', def: true, group: 'Dienste',
    label: 'Statistik: Personalpositionen ohne Dienste ausblenden',
    hint: 'Gilt für „MA-Dienste“ und „Meine Dienste“: Zeilen mit Anzahl 0 verschwinden aus der Tabelle „Personalposition“, etwa wenn ein Filter gesetzt ist.' },

  // D2 Kolleg*innen – modules/dienste-kollegen.js
  { key: 'duties_colleagues', type: 'checkbox', def: true, group: 'Dienste',
    label: 'Bereich „Kolleg*innen“ in MA-Dienste und Meine Dienste',
    hint: 'Zeigt auf Knopfdruck, mit wem man wie oft und wie lange in derselben Einheit eingeteilt war. Erst „Berechnen“ fragt die Besetzungen ab.' },

  // D3 Seite scrollt – modules/dienste-scroll.js
  { key: 'duties_page_scroll', type: 'checkbox', def: true, group: 'Dienste',
    label: 'MA-Dienste und Meine Dienste: ganze Seite scrollen statt nur der Tabelle',
    hint: 'Die Tabelle wird so lang wie ihre Zeilen, auch wenn Filter, Statistik und Kolleg*innen aufgeklappt sind. Der Tabellenkopf bleibt beim Scrollen oben stehen.' },

  // E1 Heute – modules/events-heute.js
  { key: 'events_today', type: 'checkbox', def: true, group: 'Events',
    label: 'Knopf „Heute“ in der Tagesauswahl von Events',
    hint: 'Springt auf der Event-Seite (RPT und MPO) mit einem Klick auf den heutigen Subtag. Gesperrt, wenn er schon ausgewählt ist oder heute nicht zum Event gehört.' }
].forEach(MPO.settings.define);


var __CSS = {
  "css/base.css": "/* Gemeinsames CSS für alle Portal-Seiten. Klassen bitte mit \"mpo-\" vorne, damit nichts mit dem Portal kollidiert. */\n#mpo-addons-badge {\n  position: fixed;\n  right: 8px;\n  bottom: 8px;\n  z-index: 2147482000;\n  padding: 2px 8px;\n  border: 0;\n  border-radius: 10px;\n  background: #bb0000;\n  color: #fff;\n  font: 11px/16px \"Segoe UI\", Roboto, Arial, sans-serif;\n  opacity: .55;\n  cursor: pointer;\n}\n#mpo-addons-badge:hover { opacity: 1; }\n\n/* K1 Button \"Im NIU öffnen\" und K4 NIU-Symbol in der Kursliste sind Links. MPO hat eine globale Regel\n   \"a, a:hover, a:visited, a:active { color: blau }\", die nach dem ersten Klick (:visited)\n   die Button-Klasse schlägt: blauer Text auf blauem Grund. Darum Farbe erzwingen. */\n#mpo-addons-niu-course-link,\n#mpo-addons-niu-course-link:link,\n#mpo-addons-niu-course-link:visited,\n#mpo-addons-niu-course-link:hover,\n#mpo-addons-niu-course-link:focus,\n#mpo-addons-niu-course-link:active,\n.mpo-addons-niu-list-link,\n.mpo-addons-niu-list-link:link,\n.mpo-addons-niu-list-link:visited,\n.mpo-addons-niu-list-link:hover,\n.mpo-addons-niu-list-link:focus,\n.mpo-addons-niu-list-link:active {\n  color: var(--p-button-primary-color, #fff) !important;\n  text-decoration: none !important;\n  vertical-align: middle;\n}\n#mpo-addons-niu-course-link:hover,\n.mpo-addons-niu-list-link:hover {\n  background: var(--p-button-primary-hover-background, #2563eb) !important;\n}\n#mpo-addons-niu-course-link { margin-left: .75rem; }\n\n/* K4: kleines Quadrat hinter der Kursnummer, nur das Symbol. 1.25rem: so bleibt die Zeile so hoch wie ohne Symbol\n   (live 2026-12-03: 40 px, mit 1.5rem 43 px). */\n.mpo-addons-niu-list-link {\n  display: inline-flex !important;\n  align-items: center;\n  justify-content: center;\n  width: 1.25rem !important;\n  height: 1.25rem !important;\n  padding: 0 !important;\n  margin-left: .4rem;\n}\n.mpo-addons-niu-list-link .pi { font-size: .75rem; }\n\n/* K2: Suchfeld über der Kursliste. Solange gesucht wird (Attribut an app-courseview), sind die Zeilen des\n   Portals und die Blätterleiste ausgeblendet, stattdessen steht unser eigener tbody in derselben Tabelle. */\n.mpo-addons-ks-bar {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: flex-end;\n  gap: .5rem .75rem;\n  margin: .25rem 0 .75rem;\n}\n/* \"Meine Kurse\": auf breiten Schirmen am rechten Ende der Tab-Zeile, die direkt darüber liegt.\n   Das Modul markiert dafür den gemeinsamen Rahmen und gibt die Höhe der Tab-Zeile mit. */\n@media (min-width: 992px) {\n  [data-mpo-addons-ks-tabs] { position: relative; }\n  [data-mpo-addons-ks-tabs] .mpo-addons-ks-bar {\n    position: absolute;\n    top: 0;\n    right: 0;\n    height: var(--mpo-addons-ks-tabs-h, 46px);\n    margin: 0;\n    flex-wrap: nowrap;\n    max-width: 60%; /* links bleiben die Tabs frei */\n  }\n  [data-mpo-addons-ks-tabs] .mpo-addons-ks-count {\n    min-width: 0;\n    overflow: hidden;\n    text-overflow: ellipsis;\n    white-space: nowrap;\n  }\n}\n.mpo-addons-ks-bar input.mpo-addons-ks-input {\n  flex: 0 1 24rem;\n  width: 24rem;\n  max-width: 100%;\n}\n.mpo-addons-ks-count {\n  font-size: .875rem;\n  color: var(--p-text-muted-color, #64748b);\n}\ntbody.mpo-addons-ks-body { display: none; }\napp-courseview[data-mpo-addons-ks=\"on\"] tbody.mpo-addons-ks-body { display: table-row-group; }\napp-courseview[data-mpo-addons-ks=\"on\"] tbody.p-datatable-tbody:not(.mpo-addons-ks-body),\napp-courseview[data-mpo-addons-ks=\"on\"] p-paginator,\n.mpo-addons-ks-hide { display: none !important; }\n.mpo-addons-ks-desc { color: var(--p-text-muted-color, #64748b); }\ntr.mpo-addons-ks-empty > td {\n  padding: 1rem;\n  text-align: center;\n  color: var(--p-text-muted-color, #64748b);\n}\n\n/* Kern (core/select.js, K3, E1): Während das Script eine Auswahl des Portals bedient, bleibt die aufgeklappte\n   Liste unsichtbar. */\nhtml.mpo-addons-select-busy .p-select-overlay { visibility: hidden !important; }\n\n/* D1: Zeilen der Tabelle „Personalposition“ in der Statistik, deren Anzahl 0 ist. Die Zeilen bleiben im DOM\n   (Angular verwaltet sie), !important schlägt die Klasse „flex“ des Portals. */\n.mpo-addons-ds-hide { display: none !important; }\n\n/* D2: Bereich „Kolleg*innen“ in MA-Dienste und Meine Dienste. Rahmen, Titelleiste und Innenabstand kommen von den\n   PrimeNG-Klassen des Portals (p-panel …), hier steht nur, was der Bereich darüber hinaus braucht. */\n.mpo-addons-ko-header { cursor: pointer; }\n.mpo-addons-ko-actions {\n  display: flex;\n  align-items: center;\n  gap: .75rem;\n}\n.mpo-addons-ko-progress {\n  font-size: .875rem;\n  color: var(--p-text-muted-color, #64748b);\n}\n.mpo-addons-ko-content[hidden] { display: none !important; }\n/* so hoch wie der Inhalt von „Statistik“ im Portal, damit die Liste der Dienste sichtbar bleibt */\n.mpo-addons-ko-body {\n  max-height: 33vh;\n  overflow-y: auto;\n}\n.mpo-addons-ko-table { border-collapse: collapse; }\n.mpo-addons-ko-table th,\n.mpo-addons-ko-table td {\n  padding: .2rem 1.5rem .2rem 0;\n  text-align: left;\n  vertical-align: top;\n}\n/* D2: feste Farben der Plätze 1 bis 6 und Grau für „Weitere“. Mittlere Helligkeit, damit sie auf hellem wie auf\n   dunklem Hintergrund des Portals mindestens 3:1 Kontrast haben: nachgerechnet gegen #fff und #f1f5f9 (mindestens\n   3,2:1) und gegen #18181b und #27272a (mindestens 3,5:1). Die Klasse an Zeile bzw. Kreisstück setzt\n   --mpo-addons-ko-color; Farbquadrat, Kreisstück und Balken nehmen die Farbe von dort. */\n.mpo-addons-ko-color-1 { --mpo-addons-ko-color: #3b82f6; }   /* Blau */\n.mpo-addons-ko-color-2 { --mpo-addons-ko-color: #c96f06; }   /* Orange */\n.mpo-addons-ko-color-3 { --mpo-addons-ko-color: #1f9a4c; }   /* Grün */\n.mpo-addons-ko-color-4 { --mpo-addons-ko-color: #e0457b; }   /* Pink */\n.mpo-addons-ko-color-5 { --mpo-addons-ko-color: #8b5cf6; }   /* Violett */\n.mpo-addons-ko-color-6 { --mpo-addons-ko-color: #0b93a8; }   /* Türkis */\n.mpo-addons-ko-color-rest { --mpo-addons-ko-color: #7f899b; } /* Grau */\n.mpo-addons-ko-table .mpo-addons-ko-swatch-cell { padding-right: .5rem; }\n.mpo-addons-ko-swatch {\n  display: inline-block;\n  width: .75rem;\n  height: .75rem;\n  margin-top: .3rem;\n  border-radius: 2px;\n  background: var(--mpo-addons-ko-color, #7f899b);\n}\n/* Einheiten brechen um (schmale Fenster, Handy), Zahlen nicht */\n.mpo-addons-ko-table .mpo-addons-ko-units { min-width: 8rem; white-space: normal; }\n.mpo-addons-ko-table .mpo-addons-ko-num,\n.mpo-addons-ko-table .mpo-addons-ko-numbers { white-space: nowrap; }\n/* Knöpfe in der Tabelle (Sortierung, „Weitere“) sehen aus wie Text */\n.mpo-addons-ko-sort,\n.mpo-addons-ko-flip {\n  padding: 0;\n  border: 0;\n  background: none;\n  color: inherit;\n  font: inherit;\n  cursor: pointer;\n}\n.mpo-addons-ko-sort { font-weight: inherit; }\n.mpo-addons-ko-sort-icon {\n  margin-right: .35rem;\n  font-size: .75rem;\n  visibility: hidden;\n}\n.mpo-addons-ko-sorted .mpo-addons-ko-sort-icon { visibility: visible; }\n.mpo-addons-ko-sort:hover .mpo-addons-ko-sort-icon { visibility: visible; opacity: .5; }\n.mpo-addons-ko-sorted:hover .mpo-addons-ko-sort-icon { opacity: 1; }\n.mpo-addons-ko-more { cursor: pointer; }\n.mpo-addons-ko-flip .pi { margin-right: .35rem; font-size: .75rem; }\n.mpo-addons-ko-table th { border-bottom: 1px solid var(--p-content-border-color, #cbd5e1); }\n.mpo-addons-ko-table .mpo-addons-ko-num {\n  text-align: right;\n  font-variant-numeric: tabular-nums;\n}\n.mpo-addons-ko-note {\n  margin: 0;\n  color: var(--p-text-muted-color, #64748b);\n}\n/* D2: gescheiterte Abfragen und Fehlermeldung fallen auf, der Hinweis zu nicht einsehbaren Diensten bleibt leise */\n.mpo-addons-ko-failed,\n.mpo-addons-ko-error {\n  margin: 0 0 .5rem;\n  padding: .4rem .6rem;\n  border-left: 3px solid var(--p-red-500, #ef4444);\n  background: var(--p-red-50, #fef2f2);\n  color: var(--p-red-700, #b91c1c);\n}\n.mpo-addons-ko-error { margin-bottom: 0; }\n.mpo-addons-ko-failed .p-button,\n.mpo-addons-ko-error .p-button { margin-left: .5rem; }\n.mpo-addons-ko-locked { margin-top: .5rem; }\n/* D2: Umschalter „Kreis/Balken“ in der Titelleiste, nur bei aufgeklapptem Bereich */\n.mpo-addons-ko-views { display: inline-flex; gap: .25rem; }\n.mpo-addons-ko-views[hidden] { display: none !important; }\n.mpo-addons-ko-view-icon { margin-right: .35rem; }\n/* Ring rechts neben der Tabelle; reicht die Breite nicht, rutscht er darunter. Die Tabelle darf schmaler werden als\n   ihr Inhalt (Einheiten brechen um), aber nicht breiter. */\n.mpo-addons-ko-layout {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: flex-start;\n  gap: 1rem 2rem;\n}\n.mpo-addons-ko-table-wrap {\n  flex: 1 1 24rem;\n  min-width: 0;\n  max-width: max-content;\n}\n.mpo-addons-ko-chart {\n  flex: none;\n  display: block;\n  width: 11rem;\n  height: 11rem;\n  overflow: visible;\n}\n.mpo-addons-ko-slice {\n  fill: var(--mpo-addons-ko-color, #7f899b);\n  transition: transform .15s ease, opacity .15s ease;\n}\n.mpo-addons-ko-slice.mpo-addons-ko-hot { transform: translate(var(--mpo-addons-ko-dx, 0), var(--mpo-addons-ko-dy, 0)); }\n.mpo-addons-ko-hovering .mpo-addons-ko-slice:not(.mpo-addons-ko-hot) { opacity: .35; }\n.mpo-addons-ko-chart text { fill: currentColor; }\n.mpo-addons-ko-center-main { font-size: 30px; font-weight: 700; }\n.mpo-addons-ko-center-sub { font-size: 13px; }\n.mpo-addons-ko-hovering .mpo-addons-ko-center-main { font-size: 17px; }\n.mpo-addons-ko-hovering .mpo-addons-ko-center-sub { font-size: 15px; }\n/* Ohne Variablen des Portals: mit app-dark am html werden manche davon ungültig (gesehen 2026-12-03) */\n.mpo-addons-ko-chart .mpo-addons-ko-center-sub { opacity: .7; }\n/* Hervorgehobene Zeile: leicht in ihrer Farbe hinterlegt (ohne color-mix: grau) */\n.mpo-addons-ko-table tr.mpo-addons-ko-hot > td {\n  background: rgba(128, 128, 128, .14);\n  background: color-mix(in srgb, var(--mpo-addons-ko-color) 18%, transparent);\n}\n/* Balken: die Tabelle nimmt die ganze Breite, die Balkenspalte den Rest */\n.mpo-addons-ko-table.mpo-addons-ko-wide { width: 100%; }\n.mpo-addons-ko-table .mpo-addons-ko-bar-cell { width: 40%; min-width: 6rem; padding-right: 0; }\n.mpo-addons-ko-bar {\n  display: block;\n  min-width: 2px;\n  height: .75rem;\n  margin-top: .3rem;\n  border-radius: 2px;\n  background: var(--mpo-addons-ko-color, #7f899b);\n}\n/* Handy: engere Spalten, damit Tabelle und Balken möglichst ohne waagrechtes Rollen auskommen */\n@media (max-width: 600px) {\n  .mpo-addons-ko-table th,\n  .mpo-addons-ko-table td { padding-right: .6rem; }\n  .mpo-addons-ko-table .mpo-addons-ko-units { min-width: 5rem; }\n  .mpo-addons-ko-table .mpo-addons-ko-bar-cell { min-width: 3rem; padding-right: 0; }\n}\n\n/* D3: MA-Dienste und Meine Dienste scrollen als ganze Seite (Attribut am html setzt modules/dienste-scroll.js).\n   Das Portal gibt der Liste genau die Fensterhöhe (p-table mit scrollHeight \"flex\"); aufgeklappte Bereiche im Kopf\n   lassen den Zeilen dann keinen Platz. Hier wird die Kette vom Inhaltsbereich bis zur Tabelle so hoch wie ihr\n   Inhalt, mindestens aber so hoch wie bisher (Flex-Spalte ab \"layout-content\"), und \"layout-content-wrapper\", der\n   ohnehin scrollt, scrollt die ganze Seite. Der Tabellenkopf ist beim Portal sticky und klebt dann am Fenster.\n   Meine Dienste bei Fenstern bis 990 px Breite hat keine Tabelle, sondern Karten in einem Kasten mit\n   \"overflow-scroll\", der wiederum in einem solchen Kasten mit Kopf und Bereichen steht: beide wachsen mit. */\nhtml[data-mpo-addons-dsc] .layout-content-wrapper-inside:has(app-employee-shifts, app-mpo-employee-shifts) {\n  height: auto !important;\n  min-height: 100%;\n  overflow: visible !important;\n}\nhtml[data-mpo-addons-dsc] .layout-content:has(app-employee-shifts, app-mpo-employee-shifts) {\n  display: flex !important;\n  flex-direction: column;\n  height: auto !important;\n  overflow: visible !important;\n}\nhtml[data-mpo-addons-dsc] :is(app-employee-shifts, app-mpo-employee-shifts),\nhtml[data-mpo-addons-dsc] :is(app-employee-shifts, app-mpo-employee-shifts) :has(p-table.p-datatable-flex-scrollable, .overflow-scroll),\nhtml[data-mpo-addons-dsc] :is(app-employee-shifts, app-mpo-employee-shifts) :is(p-table.p-datatable-flex-scrollable, .overflow-scroll) {\n  height: auto !important;\n  overflow: visible !important;\n}\nhtml[data-mpo-addons-dsc] :is(app-employee-shifts, app-mpo-employee-shifts) .p-datatable-flex-scrollable > .p-datatable-table-container {\n  flex: none !important;\n  overflow: visible !important;\n}\n\n/* E1: Knopf „Heute“ in der Tagesauswahl der Event-Seite. Klassen des Portals (p-button p-button-text) geben das\n   Aussehen der Pfeilknöpfe daneben; gesperrt nur blasser. Der Rahmen trägt den Tooltip. */\n.mpo-addons-today { display: inline-flex; align-items: center; }\n.mpo-addons-today .mpo-addons-today-button { white-space: nowrap; }\n.mpo-addons-today .mpo-addons-today-button:disabled { pointer-events: none; }\n"
};

var __LIBS = {};

function __adopt(e) {

}

var __SCRIPTS = {};

// ===== modules/badge.js =====
__SCRIPTS["modules/badge.js"] = function () {
// Modul A0: kleines Abzeichen unten rechts, zeigt dass MPO-Addons aktiv ist, Klick öffnet die Einstellungen.
// Einstellung core_badge ist in core/fields.js definiert.
MPO.settings.get('core_badge').then(function (on) {
  if (!on || window.top !== window.self || document.getElementById('mpo-addons-badge')) return;
  document.body.appendChild(MPO.el('button', {
    id: 'mpo-addons-badge', type: 'button',
    title: 'MPO-Addons ' + MPO.version + ' – Einstellungen öffnen',
    onclick: function () { MPO.settings.open(); }
  }, ['MPO+ ' + MPO.version]));
});

};

// ===== modules/session.js =====
__SCRIPTS["modules/session.js"] = function () {
// Modul A1: Sitzungsdauer verlängern.
// Das Login-Portal meldet nach einer einstellbaren Inaktivität ab (30 min bis 12 h, Auswahl auf /login/).
// Beim Laden einer Portal-Seite wird die Sitzung per /login/api/session geprüft und bei Bedarf auf den
// gewünschten Wert angehoben. Höchstens alle 5 Minuten, damit die API nicht bei jedem Klick befragt wird.
// Schlägt die Prüfung fehl, gilt sie als nicht gemacht: die nächste Portal-Seite prüft wieder.
// Einstellungen session_extend und session_target sind in core/fields.js definiert.
(function () {
  var API = '/login/api/session';
  var THROTTLE_MS = 5 * 60 * 1000;

  if (window.top !== window.self) return;

  Promise.all([MPO.settings.get('session_extend'), MPO.settings.get('session_target'), MPO.store.get('session_last_check', 0)])
    .then(function (v) {
      var on = v[0], target = parseInt(v[1], 10), last = v[2];
      if (!on || !target) return;
      if (Date.now() - last < THROTTLE_MS) return;
      // Zeitstempel schon vor der Abfrage setzen, damit ein zweiter Tab nicht gleichzeitig prüft;
      // bei einem Fehler wird er zurückgenommen.
      function undo() { return MPO.store.set('session_last_check', last); }
      return MPO.store.set('session_last_check', Date.now()).then(function () {
        return MPO.api(API);
      }).then(function (session) {
        var current = session && session.maxInactiveInterval;
        if (typeof current !== 'number') { MPO.warn('Sitzung: unerwartete Antwort', session); return undo(); }
        if (current >= target) { MPO.log('Sitzung: ' + current + ' s, nichts zu tun'); return; }
        return MPO.api(API, { method: 'PATCH', body: { maxInactiveInterval: target } }).then(function () {
          MPO.log('Sitzung: von ' + current + ' s auf ' + target + ' s angehoben');
          var sel = document.getElementById('maxInactiveInterval'); // Auswahl auf der Login-Portal-Seite nachziehen
          if (sel && sel.querySelector('option[value="' + target + '"]')) sel.value = String(target);
        });
      }).catch(function (err) {
        MPO.warn('Sitzung: Prüfung fehlgeschlagen, nächster Versuch auf der nächsten Portal-Seite', err);
        return undo();
      });
    })
    .catch(function (err) { MPO.warn('Sitzung: Prüfung fehlgeschlagen', err); });
})();

};

// ===== modules/landing.js =====
__SCRIPTS["modules/landing.js"] = function () {
// Modul A2: Einstellungs-Link im Login-Portal (https://portal.wrk.at/login/).
// Das Login-Portal ist serverseitig gerendert (Bootstrap 4), daher ein normaler Navbar-Eintrag.
(function () {
  var ID = 'mpo-addons-nav-settings';
  if (document.getElementById(ID) || window.top !== window.self) return;

  var link = MPO.el('a', {
    id: ID, class: 'nav-link', href: MPO.settingsUrl, title: 'Einstellungen von MPO-Addons ' + MPO.version,
    onclick: function (ev) { ev.preventDefault(); MPO.settings.open(); }
  }, ['⚙ MPO-Addons']);

  var list = document.querySelector('#navbarSupportedContent ul.navbar-nav, nav ul.navbar-nav');
  if (list) list.appendChild(MPO.el('li', { class: 'nav-item' }, [link]));
  else (document.querySelector('nav') || document.body).appendChild(link);
})();

};

// ===== modules/mpo-menu.js =====
__SCRIPTS["modules/mpo-menu.js"] = function () {
// Modul A3: Eintrag „MPO-Addons“ im Profilmenü von MPO (Klick auf Avatar/Namen oben rechts),
// direkt unter „Einstellungen“ (routerlink="/config"). Angular rendert das Menü bei Bedarf neu,
// darum observe() statt einmaligem Einfügen.
(function () {
  var ID = 'mpo-addons-menu-settings';
  if (window.top !== window.self) return;

  MPO.observe('app-sidemenu-links a[routerlink="/config"]', function (configLink) {
    var li = configLink.closest('li');
    if (!li || !li.parentNode) return;
    var next = li.nextElementSibling;
    if (next && next.querySelector('#' + ID)) return;

    var link = MPO.el('a', {
      id: ID, class: configLink.className, href: MPO.settingsUrl,
      title: 'Einstellungen von MPO-Addons ' + MPO.version,
      onclick: function (ev) { ev.preventDefault(); MPO.settings.open(); }
    }, [MPO.el('i', { class: 'pi pi-wrench' }), MPO.el('span', { text: 'MPO-Addons' })]);
    li.parentNode.insertBefore(MPO.el('li', {}, [link]), li.nextSibling);
  });
})();

};

// ===== modules/niu-kurslink.js =====
__SCRIPTS["modules/niu-kurslink.js"] = function () {
// Funktionen K1 und K4: Links vom MPO-Kurs ins NIU. Die Kursnummer ist in MPO und NIU dieselbe, Ziel ist
// <NIU>/Kripo/Kufer/CourseDetail.aspx?CourseID=<Kursnummer>. Einstellungen niu_link, niu_list_link und niu_base
// sind in core/fields.js definiert.
// K1: Auf /mpo/training/coursedetails?id=<Kursnummer> steht neben dem Feld „Nummer“ ein Button „Im NIU öffnen“.
// K4: In der Kursliste („Kurse suchen“, „Meine Kurse“) steht hinter jeder Kursnummer ein kleines Symbol mit demselben
//     Ziel, in den Zeilen des Portals wie in denen der Live-Suche (K2, gleicher Aufbau td > span.responsiveContent > a).
//     Live gesehen am 2026-12-03: dieser Aufbau mit .p-column-title „Nr“ in beiden Listen; beim Blättern und beim
//     Tab-Wechsel bleibt je Kursnummer genau ein Symbol mit passendem Ziel; Anrechnungskurse haben Kursnummern mit „A“.
(function () {
  var BTN_ID = 'mpo-addons-niu-course-link';
  var LIST_CLASS = 'mpo-addons-niu-list-link';
  var PATH_RE = /^\/mpo\/training\/coursedetails/i;
  var LIST_RE = /^\/mpo\/training\/(courses|mycourses)\/?$/i;

  function courseId(nummerValue) {
    var fromUrl = new URLSearchParams(location.search).get('id');
    if (fromUrl && /^\d+$/.test(fromUrl)) return fromUrl;
    var v = (nummerValue || '').trim();
    return /^\d+$/.test(v) ? v : null;
  }

  function remove() {
    var b = document.getElementById(BTN_ID);
    if (b) b.parentNode.removeChild(b);
  }

  MPO.settings.getAll().then(function (s) {
    var base = s.niu_base || 'https://niu.wrk.at';
    function niuUrl(id) { return base + '/Kripo/Kufer/CourseDetail.aspx?CourseID=' + id; }
    function niuTitle(id) { return 'Kurs ' + id + ' im NIU öffnen'; }

    function insert(strong) {
      if (strong.textContent.trim() !== 'Nummer' || !PATH_RE.test(location.pathname)) return;
      var label = strong.closest('label');
      var valueCell = label && label.nextElementSibling;
      if (!valueCell) return;
      var id = courseId(valueCell.textContent);
      if (!id) return;
      var href = niuUrl(id);
      var existing = document.getElementById(BTN_ID);
      if (existing && existing.parentNode === valueCell) { existing.href = href; return; }
      remove();
      valueCell.appendChild(MPO.el('a', {
        id: BTN_ID, href: href, target: '_blank', rel: 'noopener',
        class: 'p-button p-component p-button-sm', title: niuTitle(id)
      }, [
        MPO.el('span', { class: 'p-button-icon p-button-icon-left pi pi-external-link' }),
        MPO.el('span', { class: 'p-button-label', text: 'Im NIU öffnen' })
      ]));
    }

    // K4: Symbol hinter der Kursnummer. Angular kann beim Blättern die Zeile behalten und nur den Text der Kursnummer
    // tauschen: Darum zieht ein Beobachter je Kursnummer das Ziel nach. Ersetzt Angular nur den Link und behält die
    // Zelle, gehört ein vorhandenes Symbol zum alten Link und muss weg.
    function listLink(nrLink) {
      var cell = nrLink.parentNode;
      var title = cell.parentNode && cell.parentNode.querySelector('.p-column-title');
      if (!title || title.textContent.trim() !== 'Nr' || !LIST_RE.test(location.pathname)) return;
      Array.prototype.forEach.call(cell.querySelectorAll('.' + LIST_CLASS), function (old) { cell.removeChild(old); });
      var icon = null;
      function sync() {
        var id = nrLink.textContent.trim();
        if (!/^\d+$/.test(id)) { if (icon && icon.parentNode) icon.parentNode.removeChild(icon); return; }
        if (!icon) {
          icon = MPO.el('a', {
            class: LIST_CLASS + ' p-button p-component p-button-sm p-button-icon-only', target: '_blank', rel: 'noopener',
            // ein Klick soll nur den neuen Tab öffnen, nichts in der Zeile des Portals auslösen
            onclick: function (ev) { ev.stopPropagation(); }
          }, [MPO.el('span', { class: 'p-button-icon pi pi-external-link' })]);
        }
        icon.href = niuUrl(id);
        icon.title = niuTitle(id);
        icon.setAttribute('aria-label', icon.title);
        if (icon.parentNode !== cell || icon.previousSibling !== nrLink) cell.insertBefore(icon, nrLink.nextSibling);
      }
      sync();
      new MutationObserver(sync).observe(nrLink, { childList: true, characterData: true, subtree: true });
    }

    if (s.niu_list_link) MPO.observe('app-courseview td > span.responsiveContent > a:not(.' + LIST_CLASS + ')', listLink);

    if (!s.niu_link) return;
    var stop = null;
    MPO.route(function () {
      if (PATH_RE.test(location.pathname)) {
        // Angular rendert die Felder nach; observe() greift jedes neue „Nummer“-Label ab
        if (!stop) stop = MPO.observe('.field label strong', insert);
      } else {
        if (stop) { stop(); stop = null; }
        remove();
      }
    });
  });
})();

};

// ===== modules/kurs-suche.js =====
__SCRIPTS["modules/kurs-suche.js"] = function () {
// Modul K2: Live-Suche in der Kursliste auf „Kurse suchen“ (/mpo/training/courses) und
// „Meine Kurse“ (/mpo/training/mycourses). Beide Seiten zeigen dieselbe Komponente
// (app-courseview > p-table), je Kurs eine Kopfzelle td.rowHeader (Titel, Untertitel) und eine Datenzeile.
//
// Das Portal lädt alle Kurse auf einmal, im DOM stehen aber nur die Zeilen der aktuellen Listenseite, und an die
// Angular-Tabelle kommt ein Userscript nicht heran. Darum liest das Modul die Antwort der Portal-Suche mit
// (MPO.readAlong, nur lesend, kein eigener Request) und zeigt, solange im Suchfeld Text steht, die passenden
// Kurse aus allen Listenseiten als eigene Zeilen in derselben Tabelle. Die Zeilen des Portals und die Blätterleiste
// sind in dieser Zeit ausgeblendet, damit auch Auswahl-Checkboxen, Sortierung und Spaltenfilter des Portals
// ohne Wirkung. Ohne mitgelesene Daten (Sandbox ohne Zugriff auf die Seite) filtert es ersatzweise die gerade
// sichtbaren Zeilen. Einstellung courses_search in core/fields.js. Live ausgemessen am 2026-11-30.
(function () {
  var KINDS = [
    { kind: 'courses', path: /^\/mpo\/training\/courses\/?$/i, api: /\/courses\/withinRange(?:[?#]|$)/ },
    { kind: 'mycourses', path: /^\/mpo\/training\/mycourses\/?$/i, api: /\/courses\/forLoggedInUser(?:[?#]|$)/ }
  ];
  var MAX_ROWS = 200;              // mehr eigene Zeilen rendern wir nicht, die Eingabe grenzt dann weiter ein
  var ATTR = 'data-mpo-addons-ks'; // an app-courseview: "on" blendet Portal-Zeilen und Blätterleiste aus (base.css)
  var HIDE = 'mpo-addons-ks-hide';

  var data = {};     // kind -> zuletzt geladene Kursliste des Portals
  var loading = {};  // kind -> Anzahl laufender Portal-Suchen
  var query = {};    // kind -> letzte Eingabe; bleibt über die SPA-Navigation erhalten (Kursdetails und zurück)
  var view = null;   // das Suchfeld der gerade angezeigten Tabelle
  var timer = null;

  function kindBy(prop, text) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i][prop].test(text)) return KINDS[i].kind;
    return null;
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(apply, 80);
  }

  // ---- Antwort der Portal-Suche mitlesen ---------------------------------------
  var stopReading = MPO.readAlong(function (url) {
    var k = kindBy('api', url);
    if (!k) return null;
    loading[k] = (loading[k] || 0) + 1;
    schedule();
    return function (list) {
      loading[k]--;
      if (Array.isArray(list)) data[k] = list;
      schedule();
    };
  });

  // ---- Vergleich ---------------------------------------------------------------
  // Kleinbuchstaben, Umlaute und Akzente auf den Grundbuchstaben, Leerraum zusammengezogen.
  function fold(s) {
    s = String(s === null || s === undefined ? '' : s).toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return s.replace(/ß/g, 'ss').replace(/\s+/g, ' ').trim();
  }
  function hasAll(hay, terms) {
    for (var i = 0; i < terms.length; i++) if (hay.indexOf(terms[i]) < 0) return false;
    return true;
  }
  // Titel ist shortName. name zeigt das Portal nur bei Anrechnungskursen als Untertitel; bei allen anderen Kursen
  // steht dort eine längere Beschreibung, die in der Liste nicht vorkommt. Gesucht wird in beidem.
  function hasSubtitle(c) { return c.isAccreditedCourse === true && !!c.name && c.name !== c.shortName; }
  function hasDescription(c) { return c.isAccreditedCourse !== true && !!c.name && c.name !== c.shortName; }
  function hayOf(c) { // alles Durchsuchbare
    if (c._mpoHay === undefined) c._mpoHay = fold([c.shortName, c.name, c.id].join(' '));
    return c._mpoHay;
  }
  function shownOf(c) { // was die Zeile ohnehin zeigt: Titel, Untertitel, Nr
    if (c._mpoShown === undefined) c._mpoShown = fold([c.shortName, hasSubtitle(c) ? c.name : '', c.id].join(' '));
    return c._mpoShown;
  }
  function byBegin(a, b) {
    var x = String(a.begin) + ' ' + String(a.beginTime), y = String(b.begin) + ' ' + String(b.beginTime);
    return x < y ? -1 : x > y ? 1 : 0;
  }

  // „Meine Kurse“ hat Tabs, die dieselbe Liste einschränken.
  function tabFilter(v) {
    var all = function () { return true; };
    if (v.kind !== 'mycourses') return all;
    var active = v.scope.querySelector('p-tabs p-tab[data-p-active="true"]');
    var name = active ? fold(active.textContent) : '';
    if (name.indexOf('absolviert') === 0) return function (c) { return c.isCompletedRegistration === true; };
    if (name.indexOf('wunschmeldung') === 0) return function (c) { return c.isRequestedRegistration === true; };
    return all;
  }

  // ---- Eigene Zeilen im Aufbau des Portals ---------------------------------------
  // Angular hängt an jedes Element der Komponente ein Attribut _ngcontent-…, an dem ihr CSS hängt; wir übernehmen es.
  function stamper(table) {
    var names = [], src = table.querySelector('thead tr');
    if (src) for (var i = 0; i < src.attributes.length; i++) if (/^_ngcontent/.test(src.attributes[i].name)) names.push(src.attributes[i].name);
    return function (tag, attrs, children) {
      var e = MPO.el(tag, attrs, children);
      names.forEach(function (n) { e.setAttribute(n, ''); });
      return e;
    };
  }

  // In die Kursdetails ohne Neuladen: URL setzen und popstate auslösen, darauf hört der Angular-Router.
  function go(href) {
    try { history.pushState(null, '', href); window.dispatchEvent(new PopStateEvent('popstate')); }
    catch (err) { location.href = href; }
  }
  function link(E, id, text) {
    var href = '/mpo/training/coursedetails?id=' + encodeURIComponent(id);
    return E('a', { href: href, style: 'cursor: pointer;', onclick: function (ev) {
      if (ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return; // neuer Tab usw. wie gewohnt
      ev.preventDefault();
      go(href);
    } }, [String(text)]);
  }
  function when(E, iso, time) {
    var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || '');
    return [(m ? m[3] + '.' + m[2] + '.' + m[1] : '') + ' ', E('span', null, [/^\d\d:\d\d$/.test(time || '') ? time : ''])];
  }
  function cell(E, title, children) {
    return E('td', null, [E('span', { class: 'p-column-title', text: title }), E('span', { class: 'responsiveContent' }, children)]);
  }
  // Die Beschreibung kommt nur dazu, wenn der Treffer sonst nicht zu sehen wäre.
  function headCell(E, c, span, terms) {
    var kids = [E('strong', null, [E('span', { class: 'responsiveContent', title: 'Kursdetails anzeigen' }, [link(E, c.id, c.shortName || c.name || c.id)])])];
    if (hasSubtitle(c)) kids.push(E('span', null, [E('br'), String(c.name)]));
    else if (hasDescription(c) && !hasAll(shownOf(c), terms)) kids.push(E('span', { class: 'mpo-addons-ks-desc' }, [E('br'), String(c.name)]));
    return E('td', { class: 'rowHeader', colspan: span }, kids);
  }
  function row(E, c, cols) {
    var quals = [];
    (c.courseQualification || []).forEach(function (q, i) {
      if (i) quals.push(E('br'));
      quals.push((i ? ' ' : '') + q.name + (q.hours ? ' (' + q.hours + 'h)' : ''));
    });
    var cells = [
      E('td'), // Auswahl-Checkbox des Portals gibt es für eigene Zeilen nicht
      cell(E, 'Nr', [link(E, c.id, c.id)]),
      cell(E, 'Von', when(E, c.begin, c.beginTime)),
      cell(E, 'Bis', when(E, c.end, c.endTime)),
      cell(E, 'Ort', [(c.location || []).join(', ')]),
      cell(E, 'Kategorie', [(c.categories || []).map(function (x) { return x && x.name; }).filter(Boolean).join(', ')]),
      cell(E, 'Status', [String(c.assignmentState || (c.state && c.state.value) || '')]),
      cell(E, 'Qualifikation', quals.length ? [E('span', null, quals)] : []),
      cell(E, 'Bereiche', [String(c.department || '')]),
      cell(E, 'Stunden', [c.hours ? c.hours + ' h' : ''])
    ];
    while (cells.length < cols) cells.push(E('td'));
    return E('tr', null, cells);
  }

  function render(v, hits, terms) {
    var inner = v.table.querySelector('table');
    if (!inner) return false;
    if (!v.body || v.body.parentNode !== inner) {
      v.body = MPO.el('tbody', { class: 'p-datatable-tbody mpo-addons-ks-body' });
      inner.appendChild(v.body);
    }
    var E = stamper(v.table);
    var firstRow = v.table.querySelector('thead tr');
    var cols = (firstRow && firstRow.children.length) || 11;
    var orig = v.table.querySelector('td.rowHeader[colspan]');
    var span = (orig && orig.getAttribute('colspan')) || '8';
    var frag = document.createDocumentFragment();
    hits.forEach(function (c) { frag.appendChild(headCell(E, c, span, terms)); frag.appendChild(row(E, c, cols)); });
    if (!hits.length) frag.appendChild(E('tr', { class: 'mpo-addons-ks-empty' }, [E('td', { colspan: String(cols), text: 'Kein Kurs passt zur Eingabe.' })]));
    v.body.textContent = '';
    v.body.appendChild(frag);
    return true;
  }

  // ---- Ersatzmodus (Mitlesen nicht möglich): sichtbare Zeilen des Portals filtern -
  function filterDom(v, terms) {
    var heads = v.table.querySelectorAll('tbody.p-datatable-tbody:not(.mpo-addons-ks-body) > td.rowHeader');
    var shown = 0;
    Array.prototype.forEach.call(heads, function (h) {
      var tr = h.nextElementSibling && h.nextElementSibling.tagName === 'TR' ? h.nextElementSibling : null;
      var nr = tr && tr.children[1] ? tr.children[1].querySelector('.responsiveContent') : null;
      var hit = hasAll(fold(h.textContent + ' ' + (nr ? nr.textContent : '')), terms);
      h.classList.toggle(HIDE, !hit);
      if (tr) tr.classList.toggle(HIDE, !hit);
      if (hit) shown++;
    });
    return shown + ' von ' + heads.length + ' Kursen auf dieser Listenseite (die übrigen werden nicht durchsucht)';
  }

  // ---- Zustand anwenden ----------------------------------------------------------
  function apply() {
    if (timer) { clearTimeout(timer); timer = null; }
    var v = view;
    if (!v || !document.documentElement.contains(v.table)) return;
    query[v.kind] = v.input.value;
    var terms = fold(v.input.value).split(' ').filter(Boolean);
    var list = data[v.kind];
    var busy = loading[v.kind] > 0;

    Array.prototype.forEach.call(v.table.querySelectorAll('.' + HIDE), function (e) { e.classList.remove(HIDE); });
    v.domMode = false;

    if (terms.length && list) {
      var scope = list.filter(tabFilter(v));
      var hits = scope.filter(function (c) { return hasAll(hayOf(c), terms); }).sort(byBegin);
      if (render(v, hits.slice(0, MAX_ROWS), terms)) {
        v.cv.setAttribute(ATTR, 'on');
        v.count.textContent = hits.length + ' von ' + scope.length + ' Kursen' +
          (hits.length > MAX_ROWS ? ', die ersten ' + MAX_ROWS + ' angezeigt' : '') + (busy ? ' · Suche läuft …' : '');
        return;
      }
    }

    v.cv.removeAttribute(ATTR);
    if (v.body) v.body.textContent = '';
    if (!terms.length) v.count.textContent = '';
    else if (busy) v.count.textContent = 'Kurse werden geladen …';
    else { v.domMode = true; v.count.textContent = filterDom(v, terms); }
  }

  function attach(table) {
    var kind = kindBy('path', location.pathname);
    var cv = table.closest('app-courseview');
    if (!kind || !cv || !table.parentNode) return;
    Array.prototype.forEach.call(table.parentNode.querySelectorAll('.mpo-addons-ks-bar'), function (b) { b.parentNode.removeChild(b); });
    if (view) view.stop.forEach(function (mo) { mo.disconnect(); });

    var input = MPO.el('input', {
      type: 'search', class: 'p-inputtext p-component mpo-addons-ks-input', autocomplete: 'off',
      placeholder: 'Liste filtern: Titel, Untertitel, Nr.', 'aria-label': 'Kursliste filtern',
      title: 'MPO-Addons: filtert die geladenen Kurse beim Tippen nach Titel, Untertitel, Beschreibung und Nummer. Mehrere Wörter müssen alle vorkommen, Esc leert das Feld.'
    });
    var count = MPO.el('span', { class: 'mpo-addons-ks-count', 'aria-live': 'polite' });
    var bar = MPO.el('div', { class: 'mpo-addons-ks-bar' }, [count, input]); // rechtsbündig, Feld ganz rechts
    table.parentNode.insertBefore(bar, table);

    var v = view = { kind: kind, cv: cv, table: table, input: input, count: count, body: null, domMode: false, stop: [],
      scope: cv.closest('.p-card-content') || cv.parentNode || document };

    // „Meine Kurse“: Die Tab-Zeile (p-tabs) steht direkt über der Komponente. Auf breiten Schirmen rückt das Feld
    // per CSS ans rechte Ende dieser Zeile (base.css), dafür braucht es deren Höhe und eine Markierung am Rahmen.
    var tabRow = null;
    Array.prototype.forEach.call(v.scope.children || [], function (c) { if (c.tagName === 'P-TABS') tabRow = c; });
    if (tabRow) {
      v.scope.setAttribute('data-mpo-addons-ks-tabs', '');
      if (tabRow.offsetHeight) bar.style.setProperty('--mpo-addons-ks-tabs-h', tabRow.offsetHeight + 'px');
    }
    input.value = query[kind] || '';
    input.addEventListener('input', schedule);
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && input.value) { input.value = ''; apply(); }
    });

    // Tab-Wechsel auf „Meine Kurse“
    var tabs = new MutationObserver(schedule);
    tabs.observe(v.scope === document ? document.documentElement : v.scope, { attributes: true, subtree: true, attributeFilter: ['data-p-active'] });
    // Im Ersatzmodus rendert Angular beim Blättern neue Zeilen: Filter nachziehen
    var rows = new MutationObserver(function () { if (v.domMode) schedule(); });
    rows.observe(table, { childList: true, subtree: true });
    v.stop.push(tabs, rows);

    apply();
  }

  MPO.settings.get('courses_search').then(function (on) {
    if (!on) { stopReading(); return; }
    MPO.observe('app-courseview p-table', attach);
  });
})();

};

// ===== modules/kurs-zeilen.js =====
__SCRIPTS["modules/kurs-zeilen.js"] = function () {
// Modul K3: Zeilen pro Seite in der Kursliste („Kurse suchen“, „Meine Kurse“).
// Das Portal beginnt immer mit 10 Zeilen und bietet 10, 20, 50, 100 an. Das Modul wählt beim Erscheinen der
// Tabelle den eingestellten Wert in der Auswahl der Blätterleiste (p-paginator p-select) über MPO.selectOption
// (core/select.js), so wie man es von Hand täte. Je Tabelle einmal; wer danach selbst umstellt, behält seinen Wert.
// Einstellung courses_rows in core/fields.js ("0" = Portal-Standard, nichts tun).
//
// Am Live-System (2026-11-30) ausgemessen, was nur K3 betrifft:
// - Bei leerer Tabelle ist die Auswahl deaktiviert (Klasse p-disabled) und nimmt keinen Klick an.
// - Nach dem Umstellen scrollt das Portal zum Tabellenanfang; beim Laden der Seite soll sie aber oben bleiben.
(function () {
  var PATH_RE = /^\/mpo\/training\/(courses|mycourses)\/?$/i;
  function label(sel) {
    var l = sel.querySelector('.p-select-label');
    return l ? l.textContent.trim() : '';
  }

  // Merkt die Scroll-Positionen über der Auswahl. hold() setzt sie bei jedem Scrollen zurück, bis release() kommt.
  function scrollKeeper(from) {
    var kept = [];
    for (var e = from.parentElement; e; e = e.parentElement) kept.push({ e: e, top: e.scrollTop, left: e.scrollLeft });
    function restore() {
      kept.forEach(function (k) {
        if (k.e.scrollTop !== k.top) k.e.scrollTop = k.top;
        if (k.e.scrollLeft !== k.left) k.e.scrollLeft = k.left;
      });
    }
    return {
      hold: function () { window.addEventListener('scroll', restore, true); },
      release: function () { restore(); window.removeEventListener('scroll', restore, true); }
    };
  }

  // cb läuft, sobald die Auswahl bedienbar ist, auch wenn das erst nach einer späteren Suche ist.
  function whenUsable(sel, cb) {
    function usable() { return !!label(sel) && !sel.classList.contains('p-disabled'); }
    if (usable()) { cb(); return; }
    var mo = new MutationObserver(function () {
      if (!usable()) return;
      mo.disconnect();
      cb();
    });
    mo.observe(sel, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true, characterData: true });
  }

  // Nicht dazwischenfunken, solange jemand tippt (der Fokus würde kurz wandern) oder die Live-Suche (K2)
  // die Blätterleiste ausgeblendet hat.
  function inTheWay(sel) {
    var a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
    return !!sel.closest('app-courseview[data-mpo-addons-ks="on"]');
  }

  function setRows(sel, rows) {
    if (label(sel) === rows || !document.documentElement.contains(sel)) return;
    function retry() { setTimeout(function () { setRows(sel, rows); }, 500); }
    if (inTheWay(sel)) { retry(); return; }

    var scroll = scrollKeeper(sel);
    var started = MPO.selectOption(sel, function (options) {
      var hit = null;
      Array.prototype.forEach.call(options, function (o) { if (o.textContent.trim() === rows) hit = o; });
      return hit;
    }, {
      onPick: scroll.hold, // nach dem Umstellen holt das Portal den Tabellenanfang ins Bild: Seite soll stehen bleiben
      done: function (hit) {
        scroll.release();
        if (!hit) MPO.warn('Zeilen pro Seite: Eintrag ' + rows + ' nicht gefunden, Portal-Standard bleibt');
      }
    });
    if (!started) retry(); // jemand hat die Auswahl gerade selbst offen
  }

  MPO.settings.get('courses_rows').then(function (rows) {
    rows = String(rows || '0');
    if (!/^[1-9]\d*$/.test(rows)) return;
    MPO.observe('app-courseview p-paginator p-select', function (sel) {
      if (PATH_RE.test(location.pathname)) whenUsable(sel, function () { setRows(sel, rows); });
    });
  });
})();

};

// ===== modules/dienste-kollegen.js =====
__SCRIPTS["modules/dienste-kollegen.js"] = function () {
// Modul D2: Bereich „Kolleg*innen“ in „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO).
// Dritter aufklappbarer Bereich nach „Filter für Personalposition“ und „Statistik“, im Aufbau der Portal-Bereiche.
// „Berechnen“ in der Titelleiste fragt für jede Einheit der gefilterten Dienste die Besetzung ab und zeigt je
// Kolleg*in die gemeinsamen Dienste und Stunden. Ohne Klick stellt das Modul keine Abfrage. Die Übersicht folgt
// den Filtern des Portals und prüft ihre Zahl der Dienste gegen die Blätterleiste. Während des Ladens wird
// „Berechnen“ zu „Abbrechen“; eine gescheiterte Abfrage wird einmal wiederholt. Zeilen, die das Portal auf der Seite
// nicht aufklappen lässt, fragt das Modul nicht ab und nennt ihre Zahl. Die Tabelle zeigt die ersten sechs
// Kolleg*innen mit Farbquadrat, darunter „Weitere“ zum Ausklappen, je Kolleg*in auch die Einheiten; ein Klick auf
// „Dienste“ oder „Stunden“ sortiert um. Daneben ein Ring mit den sechs Farben und Grau für „Weitere“ (selbst als SVG
// gezeichnet), umschaltbar auf Balken als Spalte der Tabelle; Zeile und Stück heben beim Überfahren einander hervor.
// Einstellung duties_colleagues in core/fields.js, gespeicherte Sortierung duties_colleagues_sort und Ansicht
// duties_colleagues_chart (beide ohne Eintrag im Einstellungsdialog). Spec: Issue #2, Tickets #3 (einfache
// Übersicht), #4 (Filter), #5 (Abbrechen, Fehler, nicht einsehbare Dienste), #6 (die ersten sechs, „Weitere“,
// Sortierung, Einheiten) und #7 (Kreis und Balken).
//
// Datenquellen (nur lesend):
// - Dienste: mitgelesen (MPO.readAlong) aus GET …/api/shift/self bzw. …/api/shift/employee/{id}. Je Dienst eine
//   Liste normUnitsOfEvent (Personalpositionen); eine Zeile der Portal-Tabelle ist eine Personalposition eines
//   Dienstes. Das Modul startet deshalb auf allen Seiten von MPO und RPT: Das Portal fragt die Dienste sofort beim
//   Seitenwechsel ab, das Mitlesen muss dann schon laufen. Fehlt die Antwort trotzdem (Seite direkt geladen und das
//   Portal war schneller), löst „Berechnen“ den Knopf „Daten neu laden“ des Portals aus.
// - Eltern-Einheiten: mitgelesen aus POST …/api/normunitofevent/ids; ihr Name ist der Wert des Filters „Normeinheit“.
// - Nicht sichtbare Eventtage (nur Meine Dienste): mitgelesen aus POST …/api/eventday/ids/invisible.
// - Rechte: GET /rpt/api/me (divisionRoles). Meine Dienste fragt sie bei jedem Aufbau der Ansicht ab, das RPT nur
//   beim Start der App: Hat das Modul sie nicht mitgelesen, fragt „Berechnen“ sie einmal je Seitenladen selbst ab;
//   scheitert das, gelten alle Dienstpläne als nicht einsehbar.
// - Besetzung: eigene Abfrage GET /rpt/api/normunitofevent/parent/{parentId}, dieselbe, die das Portal beim
//   Aufklappen einer Zeile stellt. Höchstens vier gleichzeitig, je Einheit höchstens einmal je Seitenladen;
//   das Ergebnis bleibt im Arbeitsspeicher, nichts wird dauerhaft gespeichert.
//
// Am Live-System angesehen (2026-12-03; siehe FUNKTIONEN.md):
// - Die Bereiche des Portals sind p-panel in je einem div.mt-1 im Kopf der Liste (schmale Ansicht von Meine
//   Dienste: über der Kartenliste). Der eigene Bereich nutzt dieselben PrimeNG-Klassen, ist aber kein p-panel.
// - Person in der Besetzung: shiftAssignment.employment.employee (id, firstName, lastName), Dienstnummer in
//   employment.employmentNumber. Die eigenen Personalpositionen in den Diensten tragen dieselbe Einteilung:
//   daraus ergibt sich, wessen Dienste angezeigt werden.
// - Filter (Code des Portals gelesen, live nachgezählt): siehe „Filter des Portals“ unten. Meine Dienste lässt
//   beendete Dienste ohne besetzte Personalposition weg, MA-Dienste nicht. MA-Dienste baut beim Neuladen den
//   Filterbereich neu auf (alle Felder leer), Meine Dienste behält die Filter beim Zeitraumwechsel.
// - Dunkle Darstellung: das Portal setzt die Klasse app-dark am html; die Farben der Plätze sind darum fest und von
//   mittlerer Helligkeit statt an das Thema gebunden.
//   Nur mit app-dark am html (2026-12-03) werden manche Variablen des Portals ungültig: Der Ring nutzt darum keine (Lücken zwischen
//   den Stücken gezeichnet, Schrift in der Textfarbe).
(function () {
  var PATH_RE = /^\/(rpt\/workingtime\/employeeshifts|mpo\/rpt\/mpoemployeeshifts)(\/|$)/i;
  var ID = 'mpo-addons-ko';

  var SHIFTS_RE = /(?:^|\/)api\/shift\/(?:self|employee\/[^\/?#]+)(?:[?#]|$)/i;
  var UNITS_RE = /(?:^|\/)api\/normunitofevent\/ids\/?(?:[?#]|$)/i;
  var ME_RE = /(?:^|\/)api\/me\/?(?:[?#]|$)/i;
  var HIDDEN_RE = /(?:^|\/)api\/eventday\/ids\/invisible\/?(?:[?#]|$)/i;
  var STAFFING_API = '/rpt/api/normunitofevent/parent/';
  var ME_API = '/rpt/api/me';
  var PARALLEL = 4;
  var RUN_TITLE = 'MPO-Addons: fragt die Besetzung jeder Einheit der gefilterten Dienste ab';
  var RELOAD_WAIT = 5000; // so lange darf das Portal nach „Daten neu laden“ brauchen, bis es die Dienste abfragt
  var SORT_KEY = 'duties_colleagues_sort'; // gespeicherte Sortierung: 'duties' oder 'hours'
  var CHART_KEY = 'duties_colleagues_chart'; // gespeicherte Ansicht: 'pie' (Kreis) oder 'bars' (Balken)
  // Plätze mit eigener Farbe; die übrigen stehen unter „Weitere“ und sind grau. Die Farben selbst stehen in
  // css/base.css (Klassen mpo-addons-ko-color-1 bis -6 und -rest setzen --mpo-addons-ko-color).
  var COLORED = 6;

  var open = false;  // aufgeklappt; bleibt über erneutes Rendern und Navigation ohne Neuladen erhalten
  var asked = false; // „Berechnen“ wurde schon einmal gedrückt: ab dann zeigt der Bereich ein Ergebnis
  var ui = null;     // der Bereich, einmal gebaut und bei Bedarf umgehängt

  var shifts = null;   // die mitgelesenen Dienste; null, solange keine gültige Antwort vorliegt
  var loading = 0;     // laufende Abfragen des Portals nach Diensten
  var waiting = null;  // Zeitgeber, solange „Berechnen“ auf Dienste wartet, die das Portal gerade lädt
  var units = {};      // id -> Eltern-Einheit, mitgelesen
  var rights;          // Antwort von rpt/api/me (divisionRoles); undefined: unbekannt, null: nicht zu bekommen
  var asking = false;  // die eigene Abfrage der Rechte läuft
  var hiddenDays = null;   // eventDayId der nicht sichtbaren Eventtage zu den aktuellen Diensten (Meine Dienste); null: unbekannt
  var staffing = {};   // parentId -> Besetzung der Einheit; nur im Arbeitsspeicher
  var failed = {};     // parentId -> true: Abfrage auch in der Wiederholung gescheitert; bis zum nächsten Versuch
  var queue = [];      // Einheiten, deren Besetzung noch abzufragen ist
  var active = 0;      // laufende eigene Abfragen (Besetzungen), auch solche, die ein Abbruch nur noch auslaufen lässt
  var running = false; // ein Laden läuft, von „Berechnen“ bis zum Ende oder bis „Abbrechen“
  var batch = 0;       // Einheiten des laufenden Ladens, für den Fortschritt
  var picks = [];      // [{ box: p-multiselect, on: { Beschriftung: gewählt } }], gesehen in offenen Auswahllisten
  var pending = null;  // Zeitgeber: nach Änderungen im Portal einmal neu zeichnen
  var sortKey = 'duties'; // Spalte, nach der die Tabelle sortiert ist: 'duties' (gemeinsame Dienste) oder 'hours'
  var restOpen = false;   // „Weitere“ ausgeklappt; im Modul, weil update() den Inhalt bei jeder Portal-Änderung neu baut
  var chart = 'pie';      // Ansicht: 'pie' (Ring neben der Tabelle) oder 'bars' (Balkenspalte in der Tabelle)
  var hovered = null;     // Platz ('1' … '6', 'rest') unter der Maus; übersteht das Neuzeichnen wie restOpen
  var centers = {};       // Platz -> Text in der Mitte des Rings, solange er überfahren wird

  function text(e) { return e ? squash(e.textContent) : ''; }
  function inRpt() { return /^\/rpt\//i.test(location.pathname); } // MA-Dienste; sonst Meine Dienste (MPO)

  // ---- Dienste und Eltern-Einheiten mitlesen ---------------------------------------
  var stopReading = MPO.readAlong(function (url, method) {
    if (method === 'GET' && SHIFTS_RE.test(url)) {
      // Schon mit der Abfrage gelten die alten Dienste nicht mehr: Scheitert sie, bleibt keine Übersicht über
      // Dienste stehen, die das Portal nicht mehr zeigt (anderer Zeitraum, andere Mitarbeiter*in).
      loading++;
      shifts = null;
      hiddenDays = null;
      update();
      var mine = /\/shift\/self(?:[?#]|$)/i.test(url);
      return function (list) {
        loading--;
        if (Array.isArray(list)) shifts = mine ? list.filter(listedInMine(Date.now())) : list;
        if (waiting && !loading && !shifts) stopWaiting(); // es bleibt bei einem Versuch, der Bereich sagt es
        settle();
      };
    }
    if (method === 'POST' && UNITS_RE.test(url)) {
      return function (list) {
        if (Array.isArray(list)) list.forEach(function (u) { if (u && u.id) units[u.id] = u; });
        settle();
      };
    }
    // Meine Dienste fragt nach den Diensten, welche ihrer Eventtage nicht sichtbar sind
    if (method === 'POST' && HIDDEN_RE.test(url)) {
      return function (list) {
        hiddenDays = Array.isArray(list) ? list.map(String) : null;
        settle();
      };
    }
    // Rechte: Meine Dienste fragt sie bei jedem Aufbau der Ansicht ab, das RPT nur beim Start der App
    if (method === 'GET' && ME_RE.test(url)) {
      return function (me) {
        if (me && Array.isArray(me.divisionRoles)) { rights = me; update(); }
      };
    }
    return null;
  });

  // Nach den Diensten fragt das Portal die Eltern-Einheiten und (Meine Dienste) die nicht sichtbaren Eventtage ab.
  // Erst mit beiden steht fest, welche Zeilen es aufklappen lässt: Wartet „Berechnen“ auf das Neuladen, rechnet es
  // erst dann (oder nach Ablauf der Wartezeit mit dem, was da ist; Fehlendes gilt als gesperrt).
  function complete() {
    var rpt = inRpt();
    return !!shifts && shifts.every(function (duty) {
      return ((duty && duty.normUnitsOfEvent) || []).every(function (p) {
        return !p || ((!p.parentId || units[p.parentId]) && (rpt || !p.eventDayId || hiddenDays));
      });
    });
  }
  function settle() {
    if (waiting && !loading && complete()) { stopWaiting(); calculate(); return; }
    update();
  }

  // ---- Rechnung ------------------------------------------------------------------
  function employeeOf(position) {
    var a = position && position.shiftAssignment, e = a && a.employment && a.employment.employee;
    return e && e.id ? e : null;
  }

  // Meine Dienste führt einen Dienst nur, wenn eine seiner Personalpositionen besetzt ist oder er noch nicht zu Ende
  // ist (so im Code des Portals, 2026-12-03). MA-Dienste führt alle.
  function listedInMine(time) {
    return function (duty) {
      return ((duty && duty.normUnitsOfEvent) || []).some(function (p) { return p && p.shiftAssignment; }) ||
        Date.parse(duty && duty.endTime) > time;
    };
  }

  // ---- Filter des Portals ------------------------------------------------------------
  // Die Filter wirken im Browser. Das Portal behält von jedem Dienst die Personalpositionen, die zu allen Filtern auf
  // Personalpositionen passen; ist einer davon gesetzt, fällt ein Dienst ohne passende Personalposition weg (auch einer
  // ohne Personalposition). Dienst-Nr. und Bereitschaft prüfen den Dienst selbst. Das Modul tut dasselbe mit den
  // mitgelesenen Diensten und kommt so über alle Listenseiten.
  // Je Filter: Beschriftungen des Feldes (breite und schmale Ansicht), ob er den Dienst (duty) oder die
  // Personalposition prüft, der Wert dort, und bei Ja/Nein-Feldern die Beschriftungen in der Auswahlliste.
  // Pflicht/Optional zeigt in der breiten Ansicht „P“ (optional = false) und „O“ (live gesehen 2026-12-03); „nein“
  // und „ja“ sind die Beschriftungen der Optionen im Code des Portals, ohne die eigene Vorlage der breiten Ansicht.
  function nameOf(o) { return o && o.name; }
  var FILTERS = [
    { labels: ['Dienstplan'], value: function (p) { return p.shiftAssignment && p.shiftAssignment.divisionName; } },
    { labels: ['Dienst-Nr.', 'DienstNr.'], duty: true, value: function (d) { return d.employmentNumber; } },
    { labels: ['Bereitschaft'], duty: true, value: function (d) { return d.standby; }, words: { nein: 'false', ja: 'true' } },
    { labels: ['Event-Name'], value: function (p) { return p.shiftAssignment && p.shiftAssignment.eventName; } },
    { labels: ['Normeinheit', 'Einheit'], value: function (p) { return nameOf(units[p.parentId] && units[p.parentId].baseNormUnit); } },
    { labels: ['Funktion'], value: function (p) { return nameOf(p.baseNormUnit); } },
    { labels: ['Pflicht/Optional', 'P/O'], value: function (p) { return p.optional; },
      words: { P: 'false', O: 'true', nein: 'false', ja: 'true' } },
    { labels: ['Startort'], value: function (p) { return nameOf(p.startLocation); } }
  ];
  var COUNT_RE = /^(\d+) (?:Einträge )?ausgewählt$/;

  function filterFor(label) {
    for (var i = 0; i < FILTERS.length; i++) if (FILTERS[i].labels.indexOf(label) >= 0) return FILTERS[i];
    return null;
  }
  function pickOf(box) {
    for (var i = 0; i < picks.length; i++) if (picks[i].box === box) return picks[i];
    var pick = { box: box, on: {} };
    picks.push(pick);
    return pick;
  }
  // Die gewählten Werte stehen nur in der offenen Auswahlliste (li[role=option], aria-selected); das Feld selbst
  // zeigt ab zwei Werten nur ihre Anzahl. Das Modul merkt sich darum, was es in offenen Listen sieht.
  function notePicks(listView) {
    picks = picks.filter(function (p) { return document.contains(p.box); });
    [].forEach.call(listView.querySelectorAll('p-multiselect'), function (box) {
      var options = box.querySelectorAll('li[role=option]');
      if (!options.length) return;
      var pick = pickOf(box);
      [].forEach.call(options, function (li) { pick.on[text(li)] = li.getAttribute('aria-selected') === 'true'; });
    });
  }
  function filterPanel(listView) {
    var panels = listView.querySelectorAll('p-panel');
    for (var i = 0; i < panels.length; i++) {
      if (/^Filter/.test(text(panels[i].querySelector('.p-panel-header')))) return panels[i];
    }
    return null;
  }
  function labelOf(box, panel) {
    for (var e = box.parentNode; e && e !== panel; e = e.parentNode) {
      for (var c = e.firstElementChild; c; c = c.nextElementSibling) if (c.tagName === 'LABEL') return text(c);
    }
    return '';
  }
  // Die gesetzten Filter als [{ filter, values }] (Werte als Zeichenketten), oder null, wenn sich eine Auswahl nicht
  // sicher lesen lässt. Ein leeres Feld löscht nebenbei, was sich das Modul dazu gemerkt hat: Das Portal leert Felder
  // ohne offene Liste („Filter leeren“), danach gilt das Gemerkte nicht mehr.
  function readFilters(listView) {
    var set = [], panel = listView && filterPanel(listView);
    var boxes = panel ? panel.querySelectorAll('p-multiselect') : [];
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i], field = text(box.querySelector('.p-multiselect-label')), pick = pickOf(box);
      if (!field || box.querySelector('.p-multiselect-label-empty')) { pick.on = {}; continue; }
      var seen = Object.keys(pick.on).filter(function (k) { return pick.on[k]; });
      var count = COUNT_RE.exec(field), filter = filterFor(labelOf(box, panel)), values;
      if (count) values = seen.length === +count[1] ? seen : null;
      else if (!seen.length) values = [field]; // ein Wert, der im Feld steht
      else values = seen.slice().sort().join('\n') === field.split(', ').sort().join('\n') ? seen : null;
      if (!filter || !values) return null;
      set.push({ filter: filter, values: values.map(function (v) { return (filter.words && filter.words[v]) || v; }) });
    }
    return set;
  }
  // Leerzeichen zusammengefasst, wie gelesen: Werte aus dem Portal enden mitunter auf ein Leerzeichen (ein
  // Event-Name, gesehen 2026-12-03), die Beschriftung im Feld nicht.
  function squash(s) { return s.replace(/\s+/g, ' ').trim(); }
  function passes(set, item) {
    return set.every(function (s) {
      var value = s.filter.value(item);
      return value !== null && value !== undefined && s.values.indexOf(squash(String(value))) >= 0;
    });
  }
  // Die Dienste, die nach den Filtern übrig sind, je mit ihren übrigen Personalpositionen
  function filtered(list, set) {
    var onDuty = set.filter(function (s) { return s.filter.duty; });
    var onPositions = set.filter(function (s) { return !s.filter.duty; });
    var out = [];
    (list || []).forEach(function (duty) {
      if (!duty || !passes(onDuty, duty)) return;
      var positions = (duty.normUnitsOfEvent || []).filter(function (p) { return p && passes(onPositions, p); });
      if (onPositions.length && !positions.length) return;
      out.push({ duty: duty, positions: positions });
    });
    return out;
  }
  // Blätterleiste des Portals: „… von X Einträgen, (Y insgesamt)“; X und Y zählen Dienste, nicht Zeilen.
  // null ohne Blätterleiste (schmale Ansicht von Meine Dienste), false, wenn sie da ist, aber anders lautet.
  function portalCount(listView) {
    var pager = listView && listView.querySelector('p-paginator');
    if (!pager) return null;
    var m = /von ([\d.]+) Eintr\S*,? \(([\d.]+) insgesamt\)/.exec(text(pager.querySelector('.p-paginator-current')));
    function number(s) { return +s.replace(/\./g, ''); }
    return m ? { shown: number(m[1]), all: number(m[2]) } : false;
  }

  // Lässt das Portal auf dieser Seite die Zeile aufklappen? Nachgebaut nach seinem Code (2026-12-03), live geprüft:
  // Beide Seiten brauchen die Eltern-Einheit (aus normunitofevent/ids). MA-Dienste: ADMIN-Recht an irgendeinem
  // Dienstplan oder 01_DISPONIEREN an dem Dienstplan der Zeile (Name gleich, Groß- und Kleinschreibung egal).
  // Meine Dienste: Eventtag nicht unter den nicht sichtbaren und irgendeine Rolle, deren Name mit dem Namen des
  // Dienstplans beginnt (Groß- und Kleinschreibung egal). Fehlt eine Antwort, gilt die Zeile als gesperrt.
  function lower(s) { return String(s).toLowerCase(); }
  function viewable(p) {
    if (!p.parentId || !units[p.parentId]) return false;
    var plan = p.shiftAssignment && p.shiftAssignment.divisionName;
    var roles = (rights && rights.divisionRoles) || [];
    if (inRpt()) {
      // wie im Portal: ohne Dienstplan gesperrt, auch mit ADMIN
      return !!plan && roles.some(function (r) {
        var can = (r && r.permissions) || [];
        return can.indexOf('ADMIN') >= 0 || (lower(r.name) === lower(plan) && can.indexOf('01_DISPONIEREN') >= 0);
      });
    }
    if (p.eventDayId && (!hiddenDays || hiddenDays.indexOf(String(p.eventDayId)) >= 0)) return false;
    // wie im Portal: ein leerer Name passt auf jede Rolle, ein fehlender wird als „undefined“ verglichen
    return roles.some(function (r) { return r && lower(r.name).indexOf(lower(plan)) === 0; });
  }

  // Eine Zeile der Portal-Tabelle ist eine Personalposition eines Dienstes. Gerechnet wird nur über Zeilen, die das
  // Portal aufklappen lässt; die übrigen zählt locked. Dienste ohne Personalposition haben keine Zeile mit Einheit
  // und zählen nirgends.
  function rowsOf(selected) {
    var rows = [];
    rows.locked = 0;
    rows.lockedStarts = []; // Beginn der Dienste der gesperrten Zeilen (ms), für die Daten im Hinweis
    selected.forEach(function (s) {
      s.positions.forEach(function (p) {
        if (!viewable(p)) { rows.locked++; rows.lockedStarts.push(Date.parse(s.duty.startTime)); return; }
        var a = p.shiftAssignment || {}, person = employeeOf(p);
        var from = Date.parse(a.shiftStartTime || s.duty.startTime), to = Date.parse(a.shiftEndTime || s.duty.endTime);
        if (!(to > from)) return;
        rows.push({ unit: String(p.parentId), from: from, to: to, person: person ? person.id : null });
      });
    });
    return rows;
  }
  // Einheiten der Zeilen ohne Wiederholung, in der Reihenfolge der Zeilen
  function unitsOf(rows) {
    var seen = {}, out = [];
    rows.forEach(function (r) { if (!seen[r.unit]) { seen[r.unit] = true; out.push(r.unit); } });
    return out;
  }
  function missing(rows) {
    return unitsOf(rows).filter(function (id) { return !Object.prototype.hasOwnProperty.call(staffing, id); });
  }
  // Gesamtlänge einander überlappender Zeitspannen [[von, bis], …] in Millisekunden
  function unionLength(spans) {
    var total = 0, end = -Infinity;
    spans.slice().sort(function (a, b) { return a[0] - b[0]; }).forEach(function (s) {
      if (s[1] <= end) return;
      total += s[1] - Math.max(s[0], end);
      end = s[1];
    });
    return total;
  }
  // Name der Einheit wie in der Spalte „Einheit“ des Portals: der Name der Eltern-Einheit
  function unitName(id) {
    var u = units[id];
    return String(nameOf(u && u.baseNormUnit) || (u && u.name) || '?');
  }
  // Je Kolleg*in (employee.id, nicht Dienstnummer): Zeilen mit zeitlicher Überschneidung, deren Dauer und je Name der
  // Einheit die Zahl dieser Zeilen. Ohne die angezeigte Person, unbesetzte Personalpositionen und Material.
  function overview(rows) {
    var shown = {}, people = {}; // shown: employee.id der Person, deren Dienste angezeigt werden
    rows.forEach(function (r) { if (r.person) shown[r.person] = true; });
    rows.forEach(function (r) {
      var spans = {}; // employee.id -> Überschneidungen in dieser Zeile
      (staffing[r.unit] || []).forEach(function (p) {
        var e = employeeOf(p);
        if (!e || shown[e.id] || p.materialAssignment || (p.baseNormUnit && p.baseNormUnit.type === 'm')) return;
        var a = p.shiftAssignment;
        var from = Math.max(r.from, Date.parse(a.shiftStartTime)), to = Math.min(r.to, Date.parse(a.shiftEndTime));
        if (!(to > from)) return;
        var who = people[e.id] || (people[e.id] = { name: [e.lastName, e.firstName].filter(Boolean).join(', '), numbers: [], duties: 0, ms: 0, units: {} });
        var number = a.employment.employmentNumber;
        if (number !== null && number !== undefined && who.numbers.indexOf(number) < 0) who.numbers.push(number);
        (spans[e.id] || (spans[e.id] = [])).push([from, to]);
      });
      Object.keys(spans).forEach(function (id) {
        var who = people[id], name = unitName(r.unit);
        who.duties++;
        who.ms += unionLength(spans[id]);
        who.units[name] = (who.units[name] || 0) + 1;
      });
    });
    return Object.keys(people).map(function (id) { return people[id]; });
  }
  // Nach gemeinsamen Diensten, bei Gleichstand nach Stunden; nach Stunden umgekehrt; zuletzt nach Name, damit die
  // Plätze und damit die Farben bei jedem Neuzeichnen gleich bleiben
  function ranked(people, key) {
    return people.slice().sort(function (a, b) {
      var duties = b.duties - a.duties, ms = b.ms - a.ms;
      return (key === 'hours' ? ms || duties : duties || ms) || compare(a.name, b.name);
    });
  }
  function compare(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  // „RTW (9), KTW (2)“: nach Häufigkeit, bei Gleichstand nach Name; Name und Anzahl bleiben beim Umbruch zusammen
  function unitList(counts) {
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || compare(a, b); })
      .map(function (name) { return name + '\u00a0(' + counts[name] + ')'; }).join(', ');
  }
  // Stunden wie in der Statistik des Portals: zwei Nachkommastellen, Komma, Punkt als Tausendertrennzeichen
  function hours(ms) {
    var parts = (ms / 3600000).toFixed(2).split('.');
    return grouped(parts[0]) + ',' + parts[1];
  }
  // ganze Zahl mit Punkt als Tausendertrennzeichen, wie im Portal
  function grouped(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, '.'); }

  // ---- Besetzungen abfragen ---------------------------------------------------------
  // Nichts läuft: kein Laden, keine auslaufende Abfrage nach „Abbrechen“, kein Warten auf das Portal oder die Rechte
  function idle() { return !running && !active && !waiting && !asking; }

  function pump() {
    while (running && active < PARALLEL && queue.length) fetchStaffing(queue.shift());
    if (running && !queue.length && !active) running = false;
    update();
  }
  // „Abbrechen“: keine weitere Abfrage starten. Laufende enden noch, ihr Ergebnis bleibt im Arbeitsspeicher.
  function cancel() {
    queue = [];
    running = false;
    update();
  }
  // Eine Einheit abfragen, bei Fehler einmal wiederholen (nicht mehr nach „Abbrechen“). Scheitert auch die
  // Wiederholung, gilt die Einheit bis zum nächsten Versuch als gescheitert.
  function fetchStaffing(id) {
    var tries = 0;
    function attempt() {
      tries++;
      return MPO.api(STAFFING_API + encodeURIComponent(id)).then(function (list) {
        if (!Array.isArray(list)) throw new Error('unerwartete Antwort');
        staffing[id] = list;
      });
    }
    active++;
    attempt().then(null, function () {
      if (running) return attempt();
    }).then(null, function (err) {
      MPO.warn('Kolleg*innen: Besetzung konnte nicht geladen werden', err);
      if (tries > 1) failed[id] = true;
    }).then(function () { active--; pump(); });
  }

  // ---- Bereich bauen und anzeigen ------------------------------------------------
  function build() {
    var el = MPO.el;
    var title = el('span', { class: 'font-bold' });
    var progress = el('span', { class: 'mpo-addons-ko-progress', 'aria-live': 'polite' });
    var run = el('button', { type: 'button', class: 'p-button p-component p-button-sm mpo-addons-ko-run', text: 'Berechnen',
      title: RUN_TITLE,
      onclick: function (ev) { ev.stopPropagation(); if (running) cancel(); else calculate(); } });
    // Umschalter „Kreis/Balken“: ein Klick darauf soll nicht zugleich den Bereich umklappen
    function viewButton(key, label, symbol) {
      return el('button', { type: 'button', class: 'p-button p-component p-button-sm p-button-secondary mpo-addons-ko-view',
        'data-mpo-addons-view': key, title: label + ' zeigen', onclick: function (ev) { ev.stopPropagation(); showAs(key); } }, [
        el('span', { class: 'pi ' + symbol + ' mpo-addons-ko-view-icon', 'aria-hidden': 'true' }), label]);
    }
    var views = el('span', { class: 'mpo-addons-ko-views', role: 'group', 'aria-label': 'Ansicht' }, [
      viewButton('pie', 'Kreis', 'pi-chart-pie'), viewButton('bars', 'Balken', 'pi-chart-bar')]);
    var icon = el('span', { class: 'pi pi-plus' });
    var toggle = el('button', { type: 'button', 'aria-controls': ID + '-content',
      class: 'p-panel-toggle-button p-button p-button-icon-only p-button-rounded p-button-secondary p-button-text p-component' }, [icon]);
    // wie im Portal (toggler="header"): ein Klick irgendwo in der Titelleiste klappt um
    var header = el('div', { class: 'p-panel-header mpo-addons-ko-header', onclick: function () { open = !open; update(); } }, [
      title, el('div', { class: 'p-panel-header-actions p-panel-icons-end mpo-addons-ko-actions' }, [progress, views, run, toggle])
    ]);
    var body = el('div', { class: 'p-panel-content mpo-addons-ko-body' });
    // Abstimmung Zeile <-> Kreisstück: ein Zuhörer für den ganzen Inhalt, weil update() Zeilen und Stücke neu baut
    function follow(ev) {
      var at = ev.target && ev.target.closest ? ev.target.closest('[data-mpo-addons-place]') : null;
      highlight(at ? at.getAttribute('data-mpo-addons-place') : null);
    }
    body.addEventListener('mouseover', follow);
    body.addEventListener('focusin', follow);
    body.addEventListener('mouseleave', function () { highlight(null); });
    window.addEventListener('resize', sizeRing);
    // Fokus verlässt den Inhalt (Tastatur): sonst bliebe die Hervorhebung stehen
    body.addEventListener('focusout', function (ev) { if (!body.contains(ev.relatedTarget)) highlight(null); });
    var content = el('div', { class: 'mpo-addons-ko-content', id: ID + '-content', role: 'region' }, [body]);
    var panel = el('div', { class: 'p-panel p-component p-panel-toggleable mpo-addons-ko', id: ID }, [header, content]);
    return { wrap: el('div', { class: 'mpo-addons-ko-wrap' }, [panel]), title: title, progress: progress, run: run, views: views,
      icon: icon, toggle: toggle, content: content, body: body, anchor: null, watch: null, watchView: null };
  }

  // Nur die ersten sechs Plätze bekommen eine Farbe, damit Tabelle und Ring dieselbe Legende haben; der Rest
  // steckt in „Weitere“. Die Farbe hängt als Klasse an der Zeile (setzt --mpo-addons-ko-color), damit Quadrat und
  // Balken sie von dort nehmen, ohne die Farbwerte im Modul zu kennen; das Kreisstück trägt dieselbe Klasse selbst.
  function table(people) {
    var el = MPO.el;
    function cell(kind, value, numeric) {
      return el('td', { class: 'mpo-addons-ko-' + kind + (numeric ? ' mpo-addons-ko-num' : ''), text: String(value) });
    }
    function swatch() { return el('td', { class: 'mpo-addons-ko-swatch-cell' }, [el('span', { class: 'mpo-addons-ko-swatch', 'aria-hidden': 'true' })]); }
    // Balken: bemessen am größten Wert der aktuellen Sortierung (bei „Weitere“ ohne Balken, darum leer)
    var bars = chart === 'bars', most = bars ? Math.max.apply(null, people.map(measure)) : 0;
    function bar(p) {
      if (!bars) return null;
      var share = p && most > 0 ? Math.round(measure(p) / most * 1000) / 10 : 0;
      return el('td', { class: 'mpo-addons-ko-bar-cell', 'aria-hidden': 'true' },
        p ? [el('span', { class: 'mpo-addons-ko-bar', style: 'width:' + share + '%' })] : []);
    }
    function row(p, place) {
      var numbers = p.numbers.slice().sort(function (a, b) { return a - b; }).join(', ');
      var key = placeKey(place);
      return el('tr', { class: 'mpo-addons-ko-person mpo-addons-ko-color-' + key, 'data-mpo-addons-place': key }, [
        swatch(), cell('name', p.name), cell('numbers', numbers), cell('units', unitList(p.units)),
        cell('duties', grouped(p.duties), true), cell('hours', hours(p.ms), true), bar(p)]);
    }
    // Spaltenüberschrift, nach der sortiert werden kann: ein Knopf, aria-sort sagt, ob gerade nach ihr sortiert ist
    function sortable(key, label, hint) {
      var on = sortKey === key;
      return el('th', { class: 'mpo-addons-ko-num', 'aria-sort': on ? 'descending' : 'none' }, [
        el('button', { type: 'button', class: 'mpo-addons-ko-sort' + (on ? ' mpo-addons-ko-sorted' : ''), title: hint + ', absteigend sortieren',
          onclick: function () { sortBy(key); } }, [
          el('span', { class: 'pi pi-sort-amount-down mpo-addons-ko-sort-icon', 'aria-hidden': 'true' }), label])
      ]);
    }
    var top = people.slice(0, COLORED), rest = people.slice(COLORED);
    var body = top.map(row);
    if (rest.length) {
      var sum = summed(rest);
      var flip = el('button', { type: 'button', class: 'mpo-addons-ko-flip', 'aria-expanded': String(restOpen),
        title: restOpen ? 'Weitere Kolleg*innen ausblenden' : 'Weitere Kolleg*innen einblenden' }, [
        el('span', { class: 'pi ' + (restOpen ? 'pi-chevron-down' : 'pi-chevron-right'), 'aria-hidden': 'true' }),
        'Weitere (' + rest.length + ')']);
      // die ganze Zeile klappt um; der Knopf darin ist für Tastatur und Vorleser
      body.push(el('tr', { class: 'mpo-addons-ko-more mpo-addons-ko-color-rest', 'data-mpo-addons-place': 'rest',
        onclick: function () { restOpen = !restOpen; update(); } }, [
        swatch(), el('td', { class: 'mpo-addons-ko-name' }, [flip]), cell('numbers', ''), cell('units', ''),
        cell('duties', grouped(sum.duties), true), cell('hours', hours(sum.ms), true), bar(null)]));
      if (restOpen) rest.forEach(function (p, i) { body.push(row(p, COLORED + i)); });
    }
    return el('table', { class: 'mpo-addons-ko-table' + (bars ? ' mpo-addons-ko-wide' : '') }, [
      el('thead', null, [el('tr', null, [
        el('th', { class: 'mpo-addons-ko-swatch-cell' }), el('th', { text: 'Name' }), el('th', { text: 'DNr.' }),
        el('th', { text: 'Einheiten', title: 'Einheiten der gemeinsamen Dienste, mit Anzahl' }),
        sortable('duties', 'Dienste', 'Gemeinsame Dienste'), sortable('hours', 'Stunden', 'Gemeinsame Stunden'),
        bars ? el('th', { class: 'mpo-addons-ko-bar-cell', 'aria-hidden': 'true' }) : null
      ])]),
      el('tbody', null, body)
    ]);
  }
  // Gemerkt wird ohne Eintrag im Einstellungsdialog: die Wahl fällt in der Tabelle, nicht dort
  function sortBy(key) {
    if (sortKey === key) return;
    sortKey = key;
    MPO.store.set(SORT_KEY, key);
    update();
  }
  function showAs(key) {
    if (chart === key) return;
    chart = key;
    MPO.store.set(CHART_KEY, key);
    update();
  }
  // Wert der aktuellen Sortierung: danach richten sich Kreisstücke und Balken
  function measure(p) { return sortKey === 'hours' ? p.ms : p.duties; }
  function summed(list) {
    var sum = { duties: 0, ms: 0 };
    list.forEach(function (p) { sum.duties += p.duties; sum.ms += p.ms; });
    return sum;
  }
  // Platz 0 … 5 hat eine Farbe ('1' … '6'), alle weiteren gehören zu „Weitere“ ('rest'); so heißen auch die Klassen
  function placeKey(place) { return place < COLORED ? String(place + 1) : 'rest'; }
  function dutiesText(n) { return grouped(n) + (n === 1 ? ' Dienst' : ' Dienste'); }

  // ---- Kreis (Ring) ---------------------------------------------------------------------
  // Selbst gezeichnet als SVG, ohne Bibliothek. Ein Stück je Zeile der eingeklappten Tabelle (die ersten sechs und
  // „Weitere“), im Uhrzeigersinn ab zwölf Uhr, Größe nach dem Wert der aktuellen Sortierung. Keine Prozentwerte: Der
  // Ring ist kein Ganzes (mehrere Kolleg*innen teilen sich dieselben Dienste); die echten Zahlen stehen im Hinweis am
  // Stück und, solange es überfahren wird, in der Mitte.
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var MID = 100, OUTER = 88, INNER = 56, POP = 6; // in Einheiten der viewBox 0 0 200 200; POP: Hervortreten
  // Lücke zwischen den Stücken (Bogenmaß), gezeichnet statt als Strich in Hintergrundfarbe: Die Farben des Portals
  // sind in der dunklen Darstellung nicht verlässlich zu lesen. Ein Stück schrumpft höchstens auf ein Drittel.
  var GAP = 0.025;
  function svg(tag, attrs, children) {
    var e = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    (children || []).forEach(function (c) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function point(radius, angle) {
    function round(n) { return Math.round(n * 100) / 100; }
    return round(MID + radius * Math.sin(angle)) + ' ' + round(MID - radius * Math.cos(angle));
  }
  // Ringstück von Winkel a bis b (Bogenmaß, 0 = zwölf Uhr). Ein voller Ring sind zwei Kreise (evenodd), weil ein
  // Bogen mit gleichem Anfang und Ende nichts zeichnet.
  function sector(a, b) {
    if (b - a >= 2 * Math.PI - 1e-9) {
      return ['M', point(OUTER, 0), 'A', OUTER, OUTER, 0, 1, 1, point(OUTER, Math.PI), 'A', OUTER, OUTER, 0, 1, 1, point(OUTER, 0), 'Z',
        'M', point(INNER, 0), 'A', INNER, INNER, 0, 1, 0, point(INNER, Math.PI), 'A', INNER, INNER, 0, 1, 0, point(INNER, 0), 'Z'].join(' ');
    }
    var large = b - a > Math.PI ? 1 : 0;
    return ['M', point(OUTER, a), 'A', OUTER, OUTER, 0, large, 1, point(OUTER, b),
      'L', point(INNER, b), 'A', INNER, INNER, 0, large, 0, point(INNER, a), 'Z'].join(' ');
  }
  function ring(people) {
    var slices = people.slice(0, COLORED).map(function (p, i) {
      return { place: placeKey(i), label: p.name, duties: p.duties, ms: p.ms, value: measure(p) };
    });
    var rest = people.slice(COLORED);
    if (rest.length) {
      var sum = summed(rest);
      slices.push({ place: 'rest', label: 'Weitere (' + rest.length + ')', duties: sum.duties, ms: sum.ms,
        value: measure(sum) });
    }
    var total = slices.reduce(function (n, s) { return n + s.value; }, 0), angle = 0;
    centers = {};
    var paths = slices.map(function (s) {
      var sweep = total ? s.value / total * 2 * Math.PI : 0, middle = angle + sweep / 2;
      var gap = slices.length > 1 ? Math.min(GAP, sweep / 3) / 2 : 0;
      var path = svg('path', { class: 'mpo-addons-ko-slice mpo-addons-ko-color-' + s.place, d: sector(angle + gap, angle + sweep - gap),
        'fill-rule': 'evenodd', 'data-mpo-addons-place': s.place,
        style: '--mpo-addons-ko-dx:' + (POP * Math.sin(middle)).toFixed(2) + 'px;--mpo-addons-ko-dy:' + (-POP * Math.cos(middle)).toFixed(2) + 'px' },
        [svg('title', null, [s.label + ': ' + dutiesText(s.duties) + ', ' + hours(s.ms) + ' Stunden'])]);
      centers[s.place] = [dutiesText(s.duties), hours(s.ms) + ' Stunden'];
      angle += sweep;
      return path;
    });
    centers[''] = [grouped(people.length), people.length === 1 ? 'Kolleg*in' : 'Kolleg*innen'];
    var lines = [svg('text', { x: MID, y: MID - 2, class: 'mpo-addons-ko-center-main', 'text-anchor': 'middle' }, [centers[''][0]]),
      svg('text', { x: MID, y: MID + 18, class: 'mpo-addons-ko-center-sub', 'text-anchor': 'middle' }, [centers[''][1]])];
    return svg('svg', { class: 'mpo-addons-ko-chart', viewBox: '0 0 ' + 2 * MID + ' ' + 2 * MID, role: 'img',
      'aria-label': 'Kreis der Kolleg*innen nach ' + (sortKey === 'hours' ? 'Stunden' : 'Diensten') }, paths.concat(lines));
  }
  // Zeile und Stück desselben Platzes hervorheben; in der Mitte stehen dann dessen Dienste und Stunden
  function highlight(place) {
    hovered = place;
    if (!ui) return;
    [].forEach.call(ui.body.querySelectorAll('[data-mpo-addons-place]'), function (e) {
      e.classList.toggle('mpo-addons-ko-hot', e.getAttribute('data-mpo-addons-place') === place);
    });
    var ringView = ui.body.querySelector('.mpo-addons-ko-chart');
    if (!ringView) return;
    var on = !!place && !!centers[place], lines = ringView.querySelectorAll('text');
    ringView.classList.toggle('mpo-addons-ko-hovering', on);
    lines[0].textContent = centers[on ? place : ''][0];
    lines[1].textContent = centers[on ? place : ''][1];
  }
  // Der Ring ist so hoch wie die Tabelle daneben, aber höchstens so hoch wie der sichtbare Inhalt (33vh, ausgeklappt
  // wird die Tabelle lang) und so breit wie Platz ist; mindestens RING_MIN. Gemessen nach dem Einfügen.
  var RING_MIN = 176;
  function sizeRing() {
    var ringView = ui && ui.body.querySelector('.mpo-addons-ko-chart'), list = ui && ui.body.querySelector('.mpo-addons-ko-table');
    if (!ringView || !list || !list.offsetHeight) return;
    var pad = getComputedStyle(ui.body), room = ui.body.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    var size = Math.max(RING_MIN, Math.min(list.offsetHeight, room, ringView.parentNode.clientWidth));
    ringView.style.width = ringView.style.height = size + 'px';
  }
  // Tabelle mit Ring daneben (bricht bei schmalem Fenster darunter um) oder, bei „Balken“, die Tabelle allein
  function overviewView(people) {
    var list = table(people);
    if (chart === 'bars') return list;
    return MPO.el('div', { class: 'mpo-addons-ko-layout' }, [MPO.el('div', { class: 'mpo-addons-ko-table-wrap' }, [list]), ring(people)]);
  }

  function count(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  // „ (03.11., 17.11.)“: Tage (Ortszeit) aufsteigend, jeder einmal, vollständig; mit Jahr nur, wenn sie in mehr als
  // einem Jahr liegen. Damit lassen sich die nicht berücksichtigten Dienste in der Liste des Portals finden.
  function dayList(times) {
    var dates = times.filter(function (ms) { return isFinite(ms); }).sort(function (a, b) { return a - b; })
      .map(function (ms) { return new Date(ms); });
    if (!dates.length) return '';
    var years = dates[0].getFullYear() !== dates[dates.length - 1].getFullYear();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    var days = [];
    dates.forEach(function (d) {
      var day = two(d.getDate()) + '.' + two(d.getMonth() + 1) + '.' + (years ? d.getFullYear() : '');
      if (days[days.length - 1] !== day) days.push(day);
    });
    return ' (' + days.join(', ') + ')';
  }
  function note(message) { return MPO.el('p', { class: 'mpo-addons-ko-note', text: message }); }

  function view() { return ui && ui.wrap.closest('app-employee-shift-list, lib-mpo-employee-shift-list'); }

  // Was gerade gilt: die gefilterten Dienste, ihre Zeilen und ob sie zur Liste des Portals passen.
  // readable: die Filter ließen sich lesen; fits: die Zahl der Dienste passt zur Blätterleiste (oder es gibt keine).
  function current() {
    var listView = view(), set = readFilters(listView);
    if (!shifts || !set) return { all: shifts, readable: !!set, rows: [] };
    var selected = filtered(shifts, set), portal = portalCount(listView);
    var rows = rowsOf(selected);
    return { all: shifts, readable: true, rows: rows, locked: rows.locked, lockedStarts: rows.lockedStarts, count: selected.length, portal: portal,
      fits: portal === null || (!!portal && portal.shown === selected.length && portal.all === shifts.length) };
  }

  // Der Bereich ist eine Funktion des Zustands: Eine Übersicht steht nur da, wenn für alle Zeilen der gefilterten
  // Dienste die Besetzung vorliegt und ihre Zahl zur Liste des Portals passt. Sonst gäbe es Zahlen, die unvollständig
  // sind oder nicht zur Tabelle passen und trotzdem vollständig aussehen.
  function update() {
    if (!ui) return;
    var el = MPO.el, state = current(), rows = state.fits ? state.rows : [];
    var lost = rows.filter(function (r) { return failed[r.unit]; });          // Zeilen, deren Abfrage scheiterte
    var gaps = missing(rows).filter(function (id) { return !failed[id]; });  // noch nie abgefragt
    ui.title.textContent = 'Kolleg*innen ' + (open ? 'ausblenden' : 'einblenden');
    ui.icon.className = 'pi ' + (open ? 'pi-minus' : 'pi-plus');
    ui.toggle.setAttribute('aria-expanded', String(open));
    ui.content.hidden = !open;
    // Nach einem Abbruch laufen Abfragen noch aus; bis dahin startet „Berechnen“ nichts Neues (höchstens vier zugleich)
    var free = idle();
    ui.run.textContent = running ? 'Abbrechen' : 'Berechnen';
    ui.run.title = running ? 'MPO-Addons: startet keine weiteren Abfragen; schon Geholtes bleibt' : RUN_TITLE;
    ui.run.disabled = !running && !free;
    ui.progress.textContent = running ? (batch - queue.length - active) + ' von ' + batch : '';
    [].forEach.call(ui.views.querySelectorAll('button'), function (b) {
      var on = b.getAttribute('data-mpo-addons-view') === chart;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('p-button-text', !on);
    });

    function again(label, hint) {
      return el('button', { type: 'button', class: 'p-button p-component p-button-sm', text: label, title: hint,
        disabled: !free, onclick: function () { calculate(); } });
    }
    var content = [], result = false; // result: der Bereich zeigt ein Ergebnis, dazu gehören die Hinweise unten
    var shown = false;                // eine Übersicht steht da: nur dann gibt es etwas umzuschalten
    if (!asked || running) content = [];
    else if (asking) content = [note('Die Rechte werden geladen …')];
    else if (waiting || loading) content = [note('Die Dienste werden geladen …')];
    else if (!shifts) content = [note('Die Dienste konnten nicht mitgelesen werden. Im Portal „Daten neu laden“ wählen, danach noch einmal „Berechnen“.')];
    else if (!state.readable) content = [note('Die gewählten Filter lassen sich nicht sicher lesen. Bitte die Filter im Portal leeren und neu wählen.')];
    else if (state.portal === false) content = [note('Die Blätterleiste des Portals lässt sich nicht lesen. Ohne Abgleich mit ihr hier keine Übersicht.')];
    else if (!state.fits) {
      content = [note('Die Zahl der Dienste passt nicht zur Liste des Portals (Bereich ' + state.count + ' von ' + state.all.length +
        ', Portal ' + state.portal.shown + ' von ' + state.portal.all + '). Darum hier keine Übersicht.')];
    } else if (gaps.length) {
      result = true;
      content = [el('div', { class: 'mpo-addons-ko-note' }, [
        el('span', { text: 'Für die gefilterten Dienste fehlen Besetzungen (' + count(gaps.length, 'Einheit', 'Einheiten') + '). ' }),
        again('Nachladen', 'MPO-Addons: fragt nur die fehlenden Besetzungen ab')
      ])];
    } else if (rows.length && lost.length === rows.length) {
      // Alles gescheitert (etwa abgelaufene Sitzung): eine leere Übersicht sähe aus wie „niemand“
      content = [el('div', { class: 'mpo-addons-ko-error', role: 'alert' }, [
        el('span', { text: 'Die Besetzungen konnten nicht geladen werden. Ist die Sitzung abgelaufen, hilft es, die Seite neu zu laden. ' }),
        again('Erneut versuchen', 'MPO-Addons: fragt die Besetzungen noch einmal ab')
      ])];
    } else {
      result = true;
      var kept = rows.filter(function (r) { return !failed[r.unit]; });
      var people = ranked(overview(kept), sortKey);
      shown = people.length > 0;
      if (shown) content = [overviewView(people)];
      else if (kept.length || !state.locked) content = [note('In den gefilterten Diensten war niemand in derselben Einheit eingeteilt.')];
    }
    // Gescheiterte Abfragen neben der Übersicht oder dem Hinweis „fehlen Besetzungen“, und zwar oben: Der Inhalt
    // rollt, ein Hinweis darunter bliebe bei langen Tabellen ungesehen
    if (result && lost.length) {
      content.unshift(el('div', { class: 'mpo-addons-ko-failed', role: 'alert' }, [
        el('span', { text: count(lost.length, 'Dienst konnte', 'Dienste konnten') + ' nicht geladen werden. ' }),
        again('Erneut versuchen', 'MPO-Addons: fragt nur die gescheiterten Besetzungen noch einmal ab')
      ]));
    }
    if (result && state.locked) {
      content.push(el('p', { class: 'mpo-addons-ko-note mpo-addons-ko-locked', text:
        count(state.locked, 'Dienst', 'Dienste') + ' ohne einsehbare Besetzung nicht berücksichtigt' + dayList(state.lockedStarts) + '.' }));
    }
    ui.body.textContent = '';
    content.forEach(function (c) { ui.body.appendChild(c); });
    // Umschalter „Kreis/Balken“ nur, wenn es etwas umzuschalten gibt (nicht bei Hinweisen statt Übersicht)
    ui.views.hidden = !open || !shown;
    sizeRing();
    highlight(hovered);
  }

  // Knopf „Daten neu laden“ des Portals in derselben Ansicht drücken, wie von Hand
  function reloadPortal() {
    var v = view();
    var icon = v && v.querySelector('.pi-refresh');
    var button = icon && icon.closest('button');
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }

  // „Berechnen“: aufklappen und abfragen, was für die gefilterten Dienste noch fehlt. Sind keine Dienste mitgelesen,
  // lädt das Portal sie neu (dabei wird mitgelesen); eine eigene Abfrage der Dienste gibt es nicht.
  function calculate() {
    open = true;
    asked = true;
    if (!idle()) { update(); return; }
    // Ohne Rechte ist unklar, was das Portal aufklappen lässt: einmal je Seitenladen selbst fragen (nur lesend)
    if (rights === undefined) { askRights(); return; }
    if (shifts) {
      var state = current();
      // Passen die Dienste nicht zur Liste des Portals, ist unklar, welche gemeint sind: nichts abfragen
      queue = state.fits ? missing(state.rows) : [];
      queue.forEach(function (id) { delete failed[id]; });
      batch = queue.length;
      running = queue.length > 0;
      pump();
      return;
    }
    // Warten, bevor das Portal neu lädt: Seine Abfrage kann schon im Klick enden (etwa wenn sie sofort scheitert).
    // Fragt das Portal in der Wartezeit gar nicht ab (oder ist nichts mitzulesen), endet das Warten mit einem Hinweis.
    // Läuft die Abfrage nach Ablauf noch, beginnt die Wartezeit neu: Nach den Diensten kann noch auf Eltern-Einheiten
    // und Eventtage gewartet werden, und die kommen nicht immer.
    function waited() {
      if (loading) { waiting = setTimeout(waited, RELOAD_WAIT); return; }
      stopWaiting();
      if (shifts) calculate(); else update();
    }
    waiting = setTimeout(waited, RELOAD_WAIT);
    if (!loading && !reloadPortal()) stopWaiting();
    update();
  }
  function askRights() {
    asking = true;
    update();
    MPO.api(ME_API).then(function (me) {
      if (rights === undefined) rights = me && Array.isArray(me.divisionRoles) ? me : null;
    }, function (err) {
      MPO.warn('Kolleg*innen: Rechte konnten nicht geladen werden, alle Dienstpläne gelten als nicht einsehbar', err);
      if (rights === undefined) rights = null;
    }).then(function () {
      asking = false;
      calculate();
    });
  }
  function stopWaiting() {
    if (waiting) clearTimeout(waiting);
    waiting = null;
  }

  // ---- Einhängen: direkt nach dem Bereich „Statistik“ ------------------------------
  // Das Portal baut seine Bereiche neu auf (andere Mitarbeiter*in, anderer Zeitraum) und entfernt dabei nur die
  // eigenen Elemente. Der Bereich hängt darum an „Statistik“: gibt es den nicht mehr, verschwindet er, kommt ein
  // neuer, wandert er dorthin. Der Bereich selbst bleibt dasselbe Element, sein Zustand geht nicht verloren.
  function statistics() {
    var panels = document.querySelectorAll('p-panel');
    for (var i = 0; i < panels.length; i++) {
      if (/^Statistik/.test(text(panels[i].querySelector('.p-panel-header')))) return panels[i];
    }
    return null;
  }
  function detach() {
    if (!ui) return;
    if (ui.watch) { ui.watch.disconnect(); ui.watch = null; }
    if (ui.watchView) { ui.watchView.disconnect(); ui.watchView = null; }
    if (ui.wrap.parentNode) ui.wrap.parentNode.removeChild(ui.wrap);
    ui.anchor = null;
  }
  function place() {
    var panel = PATH_RE.test(location.pathname) ? statistics() : null;
    if (!panel) { detach(); return; }
    // der Rahmen um den Bereich des Portals (div.mt-1, schmale Ansicht: div.w-full.mt-1), sonst der Bereich selbst
    var framed = panel.parentNode && panel.parentNode.children.length === 1;
    var anchor = framed ? panel.parentNode : panel;
    if (!ui) ui = build();
    if (ui.anchor === anchor && ui.wrap.previousElementSibling === anchor) return;
    detach();
    // gleicher Rahmen wie beim Portal, ohne die Klassen, die Angular selbst verwaltet (ng-…)
    var frame = framed ? anchor.className.split(/\s+/).filter(function (c) { return c && !/^ng-/.test(c); }) : [];
    ui.wrap.className = (frame.length ? frame.join(' ') : 'mt-1') + ' mpo-addons-ko-wrap';
    anchor.parentNode.insertBefore(ui.wrap, anchor.nextSibling);
    ui.anchor = anchor;
    ui.watch = new MutationObserver(place); // Geschwister kommen oder gehen: Platz prüfen
    ui.watch.observe(anchor.parentNode, { childList: true });
    // Filter und Blätterleiste: jede Änderung des Portals in der Ansicht rechnet neu (ohne Abfrage). Eigene Änderungen
    // im Bereich zählen nicht, sonst zeichnete er sich endlos neu.
    var listView = view();
    if (listView) {
      ui.watchView = new MutationObserver(function (records) {
        var outside = records.some(function (r) { return !ui.wrap.contains(r.target); });
        if (!outside) return;
        notePicks(listView);
        if (!pending) pending = setTimeout(function () { pending = null; update(); }, 20);
      });
      ui.watchView.observe(listView, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-selected'] });
    }
    update();
  }

  Promise.all([MPO.settings.get('duties_colleagues'), MPO.store.get(SORT_KEY, 'duties'), MPO.store.get(CHART_KEY, 'pie')]).then(function (values) {
    var on = values[0];
    if (!on) { stopReading(); return; }
    if (values[1] === 'hours') sortKey = 'hours';
    if (values[2] === 'bars') chart = 'bars';
    var stop = null;
    MPO.route(function () {
      if (PATH_RE.test(location.pathname)) {
        if (!stop) stop = MPO.observe('p-panel', place);
        place();
      } else {
        if (stop) { stop(); stop = null; }
        detach();
        // Die Dienste gehören zur verlassenen Ansicht; bei der Rückkehr lädt das Portal neu. Die Besetzungen bleiben.
        shifts = null;
        stopWaiting();
        queue = [];
        running = false;
      }
    });
  });
})();

};

// ===== modules/events-heute.js =====
__SCRIPTS["modules/events-heute.js"] = function () {
// Modul E1: Knopf „Heute“ in der Tagesauswahl der Event-Seite (RPT und MPO).
// Links vor dem Zurück-Knopf der Tagesauswahl steht ein Knopf „Heute“, der auf den heutigen Subtag springt: den
// Subtag, in dessen Zeitspanne der jetzige Augenblick fällt. Gesperrt (mit Tooltip), wenn der heutige Subtag schon
// ausgewählt ist, wenn heute nicht zum Event gehört oder solange die Subtage unbekannt sind. Der Zustand folgt dem
// Wechsel des Subtags und wird einmal pro Minute neu bestimmt (keine Abfrage). Einstellung events_today in
// core/fields.js. Spec: Issue #8.
//
// Datenquelle (nur lesend): Die Subtage samt Zeitspanne (days: id, position, startTime, endTime) stehen in der
// Antwort, mit der das Portal das Event lädt: RPT GET /rpt/api/event/{id} über XMLHttpRequest, MPO
// GET /rpt/api/event/{id}?personnelCapacityOnly=true über fetch. Das Modul liest sie mit und startet darum auf allen
// Seiten von MPO und RPT. Fehlt die Antwort (Seite direkt geladen und das Portal war schneller), liest das Modul
// einmal die Liste im Auswahlfeld („Tag N - Wt TT.MM.JJJJ“); dann gilt das Kalenderdatum als Näherung.
// Sprung und Rückweg bedienen das Auswahlfeld des Portals über MPO.selectOption (core/select.js) wie von Hand:
// aufklappen, Eintrag anklicken bzw. nur lesen. Das Portal lädt dabei den Subtag neu, wie bei eigener Auswahl;
// geschrieben wird nichts.
//
// Am Live-System angesehen (2026-12-03):
// - Tagesauswahl: p-button (pi-chevron-left), p-select, p-button (pi-chevron-right) als Geschwister, in beiden
//   Teilen gleich und auf allen Tabs der Event-Seite im RPT. Die Pfeilknöpfe sind p-button-text p-button-icon-only.
// - Das Auswahlfeld rendert beim Aufklappen alle Subtage auf einmal (92 bei einem Quartal), die Liste hängt über
//   aria-controls am Label. Was dabei für jede Auswahl des Portals gilt, steht in core/select.js.
// - Der Tab „Übersicht“ im RPT hat im Feld „Tage“ eine zweite Tagesauswahl (Behälter nicht rechtsbündig); dort
//   kommt kein Knopf hin.
// - Ausgewählter Subtag: Im RPT zieht dayId in der Adresse mit, in MPO bleibt day nach einer Auswahl über die Liste
//   stehen. Maßgeblich ist darum der Text des Auswahlfelds („Tag N“ = position).
(function () {
  var PAGE_RE = /^\/(?:rpt\/planning\/event\/detail|mpo\/rpt\/mpoevent)\/([0-9a-f-]{36})(?:\/|$)/i;
  var EVENT_RE = /(?:^|\/)api\/event\/([0-9a-f-]{36})\/?(?:[?#]|$)/i;
  var CLS = 'mpo-addons-today';
  var MINUTE = 60000;
  var LIST_WAIT = 2000;   // so lange darf das Portal nach dem Erscheinen der Tagesauswahl das Event noch liefern
  var TIPS = {
    go: 'Zum heutigen Subtag springen',
    here: 'Heute ist bereits ausgewählt',
    out: 'Heute gehört nicht zu diesem Event',
    unknown: 'Subtage werden geladen'
  };

  var daysByEvent = {}; // eventId -> [{ position, start, end }] (ms), nur im Arbeitsspeicher
  var listTried = {};   // eventId -> true: Rückweg über die Liste ist eingeplant oder gelaufen
  var buttons = [];     // eingefügte Knöpfe, die auf neue Subtage warten

  function eventId() {
    var m = PAGE_RE.exec(location.pathname);
    return m ? m[1].toLowerCase() : null;
  }

  function fromResponse(data) {
    if (!data || !Array.isArray(data.days)) return null;
    var out = [];
    data.days.forEach(function (d) {
      var s = Date.parse(d && d.startTime), e = Date.parse(d && d.endTime);
      if (d && typeof d.position === 'number' && !isNaN(s) && !isNaN(e)) out.push({ position: d.position, start: s, end: e });
    });
    return out;
  }

  // Ein leeres Ergebnis (Format geändert, nichts erkannt) gilt als unbekannt, nicht als „heute nicht im Event“.
  function learn(id, days) {
    if (!id || !days || !days.length) return;
    daysByEvent[id.toLowerCase()] = days;
    buttons.slice().forEach(function (b) { b.update(); });
  }

  // Text eines Eintrags oder des Auswahlfelds: „Tag 64 - Do 03.12.2026“ (im RPT bei einstelligen Tagen „Tag 1  - …“).
  function position(text) {
    var m = /Tag\s*(\d+)/.exec(text || '');
    return m ? +m[1] : null;
  }
  function dayFromText(text) {
    var p = position(text), m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text || '');
    if (p === null || !m) return null;
    var start = new Date(+m[3], +m[2] - 1, +m[1]);
    var end = new Date(+m[3], +m[2] - 1, +m[1] + 1);
    return { position: p, start: start.getTime(), end: end.getTime() };
  }

  function todayOf(days, now) {
    for (var i = 0; i < days.length; i++) {
      if (days[i].start <= now && now < days[i].end) return days[i];
    }
    return null;
  }

  function labelOf(sel) { return sel.querySelector('.p-select-label'); }

  function attach(sel) {
    var left = sel.previousElementSibling, right = sel.nextElementSibling;
    if (!PAGE_RE.test(location.pathname)) return;
    if (!left || !right || !left.querySelector('.pi-chevron-left') || !right.querySelector('.pi-chevron-right')) return;
    // Nur die Tagesauswahl oben rechts (Behälter rechtsbündig), nicht die im Feld „Tage“ des Tabs „Übersicht“.
    if (!sel.parentNode.classList.contains('justify-end')) return;
    if (left.previousElementSibling && left.previousElementSibling.classList.contains(CLS)) return;

    var btn = MPO.el('button', { type: 'button', 'class': 'p-button p-component p-button-text ' + CLS + '-button' },
      [MPO.el('span', { 'class': 'p-button-label', text: 'Heute' })]);
    // Tooltip am Rahmen: ein gesperrter Knopf bekommt selbst keine Mausereignisse.
    var wrap = MPO.el('span', { 'class': CLS }, [btn]);
    var target = null, timer = null;

    function update() {
      if (!document.documentElement.contains(sel)) { stop(); return; }
      var id = eventId(), days = id ? daysByEvent[id] : null;
      var today = days ? todayOf(days, Date.now()) : null;
      var chosen = position(labelOf(sel) ? labelOf(sel).textContent : '');
      var state = !days || chosen === null ? 'unknown' : !today ? 'out' : today.position === chosen ? 'here' : 'go';
      target = state === 'go' ? today.position : null;
      btn.disabled = state !== 'go';
      wrap.setAttribute('data-mpo-addons-state', state);
      wrap.title = TIPS[state];
      btn.title = TIPS[state];
      if (state === 'unknown' && !days && id && !listTried[id]) readListLater(id);
    }
    // Einmal je Event; ist die Liste gerade offen (jemand wählt selbst), später noch einmal versuchen.
    function readListLater(id) {
      listTried[id] = true;
      setTimeout(function () {
        if (eventId() !== id || daysByEvent[id] || !document.documentElement.contains(sel)) { delete listTried[id]; return; }
        var started = MPO.selectOption(sel, function (opts) {
          var days = [];
          Array.prototype.forEach.call(opts, function (o) { var d = dayFromText(o.textContent); if (d) days.push(d); });
          if (!daysByEvent[id]) learn(id, days);
          return null; // nur lesen, wieder zuklappen
        });
        if (!started) readListLater(id);
      }, LIST_WAIT);
    }
    function stop() {
      if (timer) clearInterval(timer);
      timer = null;
      mo.disconnect();
      var i = buttons.indexOf(me);
      if (i >= 0) buttons.splice(i, 1);
    }

    btn.addEventListener('click', function () {
      update();
      if (target === null) return;
      var want = target;
      MPO.selectOption(sel, function (opts) {
        var hit = null;
        Array.prototype.forEach.call(opts, function (o) { if (!hit && position(o.textContent) === want) hit = o; });
        if (!hit) MPO.warn('E1: Subtag ' + want + ' nicht im Auswahlfeld gefunden');
        return hit;
      });
    });

    var me = { update: update };
    var mo = new MutationObserver(function () { update(); });
    mo.observe(sel, { childList: true, subtree: true, characterData: true });
    buttons.push(me);
    timer = setInterval(update, MINUTE);
    left.parentNode.insertBefore(wrap, left);
    update();
  }

  // Sofort mitlesen, nicht erst nach der Einstellung: Das Portal fragt das Event gleich beim Seitenwechsel ab.
  var stopReading = MPO.readAlong(function (url, method) {
    var m = method === 'GET' && EVENT_RE.exec(url);
    if (!m) return null;
    var id = m[1];
    return function (data) {
      if (data && String(data.id || '').toLowerCase() === id.toLowerCase()) learn(id, fromResponse(data));
    };
  });

  MPO.settings.get('events_today').then(function (on) {
    if (!on) { stopReading(); return; }
    MPO.observe('p-select', attach);
  });
})();

};

// ===== modules/dienste-statistik.js =====
__SCRIPTS["modules/dienste-statistik.js"] = function () {
// Modul D1: Statistik in „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO): Personalpositionen ohne Dienste ausblenden.
// Der Bereich „Statistik“ zeigt neben dem festen Raster „Dienst“ die Tabelle „Personalposition“ mit einer Zeile
// je Personalposition. Schränkt ein Filter die Dienste im Browser ein, lässt das Portal die Zeilen stehen, für die
// kein Dienst mehr übrig ist (Stunden 0,00, Anzahl 0, Anteil 0,00). Das Modul blendet sie per Klasse aus (base.css)
// und zeigt sie wieder, sobald ihre Anzahl größer als 0 ist. Nur Anzeige: keine Abfrage, nichts wird entfernt.
// Einstellung duties_stats_hide_empty in core/fields.js.
//
// Am Live-System angesehen (2026-12-03, beide Seiten; siehe FUNKTIONEN.md), darum so gebaut:
// - Keine PrimeNG-Tabelle, sondern Zeilen aus div.flex mit je einer Zelle pro Spalte. Die Kopfzeile trägt die
//   Klasse „bottomborder“, ihre erste Zelle heißt „Personalposition“ (Meine Dienste bei Fenstern bis 990 px
//   Breite: „Personalpos.“), die Zeile „Gesamt“ trägt „topborder“. Die Zellen sind je nach Ansicht verschieden
//   breit; welche die Anzahl enthält, sagt darum die Kopfzeile.
// - Das Raster „Dienst“ ist genauso gebaut und unterscheidet sich nur durch die Überschrift der ersten Spalte.
// - Bei jeder Filteränderung ersetzt Angular die Zeilen durch neue Elemente; Kopfzeile und „Gesamt“ bleiben
//   stehen, dort ändert sich nur der Text.
// - Zugeklappt („Statistik einblenden“) steht der Inhalt des Bereichs trotzdem im DOM, nur unsichtbar.
// - Die Zeilen mit Nullen zeigen MA-Dienste und Meine Dienste bei Fenstern bis 990 px Breite. In der breiten
//   Ansicht lässt Meine Dienste solche Zeilen schon selbst leer (Zeile ohne Zellen): die bleiben unberührt.
(function () {
  var PATH_RE = /^\/(rpt\/workingtime\/employeeshifts|mpo\/rpt\/mpoemployeeshifts)(\/|$)/i;
  var HIDE = 'mpo-addons-ds-hide';
  var HEAD_RE = /^Personalpos/; // „Personalposition“ und „Personalpos.“

  function text(e) { return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }

  // Anzahl im Zahlenformat des Portals (de-AT, Tausendertrennzeichen möglich): „0“ ist null, „1.024“ nicht.
  function isZero(s) { return /^-?0+(,0+)?$/.test(s.replace(/[\s.'’]/g, '')); }

  function countColumn(header) {
    for (var i = 0; i < header.children.length; i++) if (text(header.children[i]) === 'Anzahl') return i;
    return -1;
  }

  function update(table, header) {
    var col = countColumn(header);
    if (col < 0) return;
    Array.prototype.forEach.call(table.children, function (row) {
      if (row === header) return;
      var cells = row.children;
      var hide = cells.length > col && !row.classList.contains('topborder') && text(cells[0]) !== 'Gesamt' && isZero(text(cells[col]));
      if (row.classList.contains(HIDE) !== hide) row.classList.toggle(HIDE, hide);
    });
  }

  MPO.settings.get('duties_stats_hide_empty').then(function (on) {
    if (!on) return;
    var stop = null;
    var watchers = [];

    // Je Tabelle „Personalposition“ ein eigener Beobachter: Angular ersetzt bei Filteränderungen die Zeilen
    // (childList) oder nur deren Text (characterData). Die Klasse selbst löst nichts aus (keine Attribute beobachtet).
    function watch(header) {
      var table = header.parentElement;
      if (!table || !HEAD_RE.test(text(header.children[0]))) return;
      unwatch(false);
      update(table, header);
      var mo = new MutationObserver(function () { update(table, header); });
      mo.observe(table, { childList: true, subtree: true, characterData: true });
      watchers.push({ mo: mo, table: table });
    }
    // Beobachter beenden: alle, oder nur die von Tabellen, die das Portal inzwischen verworfen hat.
    function unwatch(all) {
      watchers = watchers.filter(function (w) {
        if (!all && document.documentElement.contains(w.table)) return true;
        w.mo.disconnect();
        return false;
      });
    }

    MPO.route(function () {
      if (PATH_RE.test(location.pathname)) {
        // Der Bereich „Statistik“ kommt erst mit den Diensten ins DOM (in MA-Dienste erst nach der Wahl einer
        // Mitarbeiter*in): observe() meldet jede neue Kopfzeile, auch nach erneutem Rendern.
        if (!stop) stop = MPO.observe('.bottomborder', watch);
      } else if (stop) {
        stop(); stop = null;
        unwatch(true);
      }
    });
  });
})();

};

// ===== modules/dienste-scroll.js =====
__SCRIPTS["modules/dienste-scroll.js"] = function () {
// Modul D3: „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO) scrollen als ganze Seite.
// Das Portal zwängt die Liste in die Fensterhöhe: Die Tabelle ist ein PrimeNG-p-table mit scrollHeight „flex“, ihr
// Kopf (Zeitraum und die Bereiche „Filter für Personalposition“, „Statistik“, „Kolleg*innen“) nimmt sich den Platz
// zuerst, die Zeilen bekommen den Rest und rollen darin. Sind die Bereiche aufgeklappt, bleibt für die Zeilen nichts
// übrig; im RPT schneidet „layout-content“ (overflow: hidden) zudem alles ab, was über das Fenster hinausragt.
// Das Modul setzt nur ein Attribut am html-Element; die Regeln in css/base.css lassen die Tabelle so lang werden wie
// ihre Zeilen, und die ganze Seite scrollt. Der Tabellenkopf des Portals ist sticky und bleibt dann oben am Fenster
// stehen. Nur Anzeige: keine Abfrage, nichts am DOM des Portals geändert. Einstellung duties_page_scroll in
// core/fields.js.
(function () {
  var PATH_RE = /^\/(rpt\/workingtime\/employeeshifts|mpo\/rpt\/mpoemployeeshifts)(\/|$)/i;
  var ATTR = 'data-mpo-addons-dsc';

  MPO.settings.get('duties_page_scroll').then(function (on) {
    if (!on) return;
    MPO.route(function () {
      var root = document.documentElement;
      if (PATH_RE.test(location.pathname)) root.setAttribute(ATTR, '');
      else root.removeAttribute(ATTR);
    });
  });
})();

};

var __ENTRIES = [
  { re: [new RegExp("^https://portal\\.wrk\\.at/.*$", 'i')], libs: [], css: ["css/base.css"], scripts: ["modules/badge.js", "modules/session.js"] },
  { re: [new RegExp("^https://portal\\.wrk\\.at/login/.*$", 'i')], libs: [], css: [], scripts: ["modules/landing.js"] },
  { re: [new RegExp("^https://portal\\.wrk\\.at/mpo/.*$", 'i')], libs: [], css: [], scripts: ["modules/mpo-menu.js", "modules/niu-kurslink.js", "modules/kurs-suche.js", "modules/kurs-zeilen.js"] },
  { re: [new RegExp("^https://portal\\.wrk\\.at/mpo/.*$", 'i'), new RegExp("^https://portal\\.wrk\\.at/rpt/.*$", 'i')], libs: [], css: [], scripts: ["modules/dienste-kollegen.js", "modules/events-heute.js"] },
  { re: [new RegExp("^https://portal\\.wrk\\.at/rpt/workingtime/employeeshifts.*$", 'i'), new RegExp("^https://portal\\.wrk\\.at/mpo/rpt/mpoemployeeshifts.*$", 'i')], libs: [], css: [], scripts: ["modules/dienste-statistik.js", "modules/dienste-scroll.js"] }
];
// Dispatcher: startet je nach URL die passenden Module (CSS, Bibliotheken, Scripts).
// Wird von build.py ans Ende des Bundles gesetzt, __ENTRIES steht direkt davor.
var __started = {}, __cssDone = {}, __libDone = {};

function __run() {
  var url = location.protocol + '//' + location.host + location.pathname + location.search;
  var libs = [], css = [], scripts = [];
  function addAll(target, list) { list.forEach(function (x) { if (target.indexOf(x) < 0) target.push(x); }); }
  __ENTRIES.forEach(function (e) {
    if (!e.re.some(function (r) { return r.test(url); })) return;
    addAll(libs, e.libs); addAll(css, e.css); addAll(scripts, e.scripts);
  });

  css.forEach(function (f) { if (!__cssDone[f]) { __cssDone[f] = true; MPO.addStyle(__CSS[f]); } });
  libs.forEach(function (f) {
    if (__libDone[f]) return;
    __libDone[f] = true;
    try { __adopt(__LIBS[f]()); }
    catch (err) { MPO.error('Bibliothek konnte nicht geladen werden: ' + f, err); }
  });

  var fresh = scripts.filter(function (s) { return !__started[s]; });
  if (!fresh.length) return;
  MPO.log('v' + __VERSION + ' aktiv: ' + fresh.map(function (s) { return s.replace(/^.*\//, ''); }).join(', '));
  fresh.forEach(function (f) {
    __started[f] = true;
    try { __SCRIPTS[f](); }
    catch (err) { MPO.error('Fehler in ' + f, err); }
  });
}

(function __dispatch() {
  if (!/^portal\.wrk\.at$/i.test(location.hostname)) return; // z. B. Login bei id.wrk.at: nichts tun

  if (window.top === window.self && typeof GM_registerMenuCommand === 'function') {
    try { GM_registerMenuCommand('MPO-Addons: Einstellungen', function () { MPO.settings.open(); }); }
    catch (e) { /* Menü ist optional */ }
  }

  MPO.route(function () {
    __run();
    if (location.hash === '#' + MPO.settings.id && window.top === window.self) MPO.settings.open();
  });
})();

})();
