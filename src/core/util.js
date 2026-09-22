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
