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
