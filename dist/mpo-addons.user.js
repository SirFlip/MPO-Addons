// ==UserScript==
// @name         MPO-Addons
// @namespace    mpo.hannes
// @version      0.1.1
// @description  Erweiterungen für das MPO-Portal des Wiener Roten Kreuzes (portal.wrk.at).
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
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        unsafeWindow
// ==/UserScript==

// AUTOMATISCH ERZEUGT von build.py - nicht von Hand ändern, sondern die
// Quellen in src/ anpassen und neu bauen. Lizenz: MIT, siehe LICENSE im Repo.
// Eingebettete Bibliotheken unterliegen ihren jeweiligen Lizenzen (Header bleiben erhalten).

(function () {
// kein 'use strict': eingebettete Bibliotheken würden es erben
var __VERSION = "0.1.1";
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
// Einstellungen: Module melden ihre Felder mit MPO.settings.define(...) an, die
// Einstellungsseite wird daraus als Overlay auf jeder Portal-Seite gerendert.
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
  { key: 'niu_base', type: 'select', def: 'https://niu.wrk.at', group: 'Kurse',
    label: 'NIU-Adresse für den Link',
    options: [
      { value: 'https://niu.wrk.at', text: 'https://niu.wrk.at (extern)' },
      { value: 'http://niu', text: 'http://niu (intern)' }
    ] }
].forEach(MPO.settings.define);


var __CSS = {
  "css/base.css": "/* Gemeinsames CSS für alle Portal-Seiten. Klassen bitte mit \"mpo-\" vorne, damit nichts mit dem Portal kollidiert. */\n#mpo-addons-badge {\n  position: fixed;\n  right: 8px;\n  bottom: 8px;\n  z-index: 2147482000;\n  padding: 2px 8px;\n  border: 0;\n  border-radius: 10px;\n  background: #bb0000;\n  color: #fff;\n  font: 11px/16px \"Segoe UI\", Roboto, Arial, sans-serif;\n  opacity: .55;\n  cursor: pointer;\n}\n#mpo-addons-badge:hover { opacity: 1; }\n\n/* K1: Button \"Im NIU öffnen\" ist ein Link. MPO hat eine globale Regel\n   \"a, a:hover, a:visited, a:active { color: blau }\", die nach dem ersten Klick (:visited)\n   die Button-Klasse schlägt: blauer Text auf blauem Grund. Darum Farbe per ID erzwingen. */\n#mpo-addons-niu-course-link,\n#mpo-addons-niu-course-link:link,\n#mpo-addons-niu-course-link:visited,\n#mpo-addons-niu-course-link:hover,\n#mpo-addons-niu-course-link:focus,\n#mpo-addons-niu-course-link:active {\n  color: var(--p-button-primary-color, #fff) !important;\n  text-decoration: none !important;\n  margin-left: .75rem;\n  vertical-align: middle;\n}\n#mpo-addons-niu-course-link:hover {\n  background: var(--p-button-primary-hover-background, #2563eb) !important;\n}\n"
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
      return MPO.store.set('session_last_check', Date.now()).then(function () {
        return MPO.api(API);
      }).then(function (session) {
        var current = session && session.maxInactiveInterval;
        if (typeof current !== 'number') { MPO.warn('Sitzung: unerwartete Antwort', session); return; }
        if (current >= target) { MPO.log('Sitzung: ' + current + ' s, nichts zu tun'); return; }
        return MPO.api(API, { method: 'PATCH', body: { maxInactiveInterval: target } }).then(function () {
          MPO.log('Sitzung: von ' + current + ' s auf ' + target + ' s angehoben');
          var sel = document.getElementById('maxInactiveInterval'); // Auswahl auf der Login-Portal-Seite nachziehen
          if (sel && sel.querySelector('option[value="' + target + '"]')) sel.value = String(target);
        });
      });
    })
    .catch(function (err) { MPO.warn('Sitzung: Prüfung fehlgeschlagen', err); });
})();

};

// ===== modules/landing.js =====
__SCRIPTS["modules/landing.js"] = function () {
// Modul A2: Einstellungs-Link im Login-Portal (https://portal.wrk.at/login/).
// Die Landing Page ist serverseitig gerendert (Bootstrap 4), daher ein normaler Navbar-Eintrag.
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
// Modul K1: Link vom MPO-Kurs ins NIU.
// Auf /mpo/training/coursedetails?id=<Kursnummer> wird neben dem Feld „Nummer“ ein Button
// „Im NIU öffnen“ eingefügt, der https://niu.wrk.at/Kripo/Kufer/CourseDetail.aspx?CourseID=<Kursnummer> öffnet.
// Die Kursnummer ist in MPO und NIU dieselbe. Einstellungen niu_link und niu_base sind in core/fields.js definiert.
(function () {
  var BTN_ID = 'mpo-addons-niu-course-link';
  var PATH_RE = /^\/mpo\/training\/coursedetails/i;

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
    if (!s.niu_link) return;
    var base = s.niu_base || 'https://niu.wrk.at';

    function insert(strong) {
      if (strong.textContent.trim() !== 'Nummer' || !PATH_RE.test(location.pathname)) return;
      var label = strong.closest('label');
      var valueCell = label && label.nextElementSibling;
      if (!valueCell) return;
      var id = courseId(valueCell.textContent);
      if (!id) return;
      var href = base + '/Kripo/Kufer/CourseDetail.aspx?CourseID=' + id;
      var existing = document.getElementById(BTN_ID);
      if (existing && existing.parentNode === valueCell) { existing.href = href; return; }
      remove();
      valueCell.appendChild(MPO.el('a', {
        id: BTN_ID, href: href, target: '_blank', rel: 'noopener',
        class: 'p-button p-component p-button-sm', title: 'Kurs ' + id + ' im NIU öffnen'
      }, [
        MPO.el('span', { class: 'p-button-icon p-button-icon-left pi pi-external-link' }),
        MPO.el('span', { class: 'p-button-label', text: 'Im NIU öffnen' })
      ]));
    }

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

var __ENTRIES = [
  { re: [new RegExp("^https://portal\\.wrk\\.at/.*$", 'i')], libs: [], css: ["css/base.css"], scripts: ["modules/badge.js", "modules/session.js"] },
  { re: [new RegExp("^https://portal\\.wrk\\.at/login/.*$", 'i')], libs: [], css: [], scripts: ["modules/landing.js"] },
  { re: [new RegExp("^https://portal\\.wrk\\.at/mpo/.*$", 'i')], libs: [], css: [], scripts: ["modules/mpo-menu.js", "modules/niu-kurslink.js"] }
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
