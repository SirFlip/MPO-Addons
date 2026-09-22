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
