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
