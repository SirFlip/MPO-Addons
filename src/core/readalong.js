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
