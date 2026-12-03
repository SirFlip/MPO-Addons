// Helfer für den Live-Test am Portal (docs/agents/live-test.md). Wird als Seitenscript in den Portal-Tab geladen,
// nicht ins Userscript gebaut. Alles hängt an window.__mpoLive und gibt nur Struktur zurück (Zahlen, Kennbuchstaben,
// maskierte Texte), nie Namen oder Nummern: Die Ausgaben dürfen in Berichte und in FUNKTIONEN.md.
// Jede Funktion gibt eine Zeichenkette ohne „=“, „?“ und „&“ zurück, weil das Browser-Werkzeug Ausgaben schwärzt,
// die wie Abfrage-Strings oder Cookies aussehen.
(function () {
  var KEYS = ['mpo-addons:session_extend', 'mpo-addons:core_badge'];
  var slice = Array.prototype.slice;

  function all(selector, root) { return slice.call((root || document).querySelectorAll(selector)); }
  function text(e) { return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // Buchstaben zu W, Ziffern zu 9: zeigt die Form eines Textes ohne seinen Inhalt
  function mask(s) { return String(s).replace(/[A-Za-zÀ-ÿ]+/g, 'W').replace(/\d/g, '9'); }
  function resources(pattern) {
    return performance.getEntriesByType('resource').filter(function (e) { return pattern.test(e.name); });
  }

  var live = {
    mask: mask,
    wait: wait,

    // Vor dem Einfügen des Builds: A1 und das Abzeichen der eingefügten Kopie abschalten (live-test.md, Vorbereiten)
    prepare: function () {
      KEYS.forEach(function (k) { localStorage.setItem(k, 'false'); });
      return 'gesetzt ' + KEYS.length;
    },
    // Build einfügen; der lokale Server liefert das Repo-Wurzelverzeichnis aus
    inject: function (base) {
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = (base || 'http://127.0.0.1:8765') + '/dist/mpo-addons.user.js?' + Date.now();
        s.onload = function () { resolve('eingefügt auf ' + location.pathname); };
        s.onerror = function () { reject(new Error('Build nicht geladen: läuft der lokale Server?')); };
        document.head.appendChild(s);
      });
    },
    // Nach dem Test: alle Schlüssel mpo-addons:* entfernen und nachzählen
    cleanup: function () {
      var removed = 0, i, left = 0;
      for (i = localStorage.length - 1; i >= 0; i--) {
        if (localStorage.key(i).indexOf('mpo-addons:') === 0) { localStorage.removeItem(localStorage.key(i)); removed++; }
      }
      for (i = 0; i < localStorage.length; i++) if (localStorage.key(i).indexOf('mpo-addons:') === 0) left++;
      return 'entfernt ' + removed + ', übrig ' + left;
    },

    // Abfragen der Seite, deren Adresse zum Muster passt: Anzahl, verschiedene Adressen, höchste Gleichzeitigkeit.
    // since: nur Abfragen ab diesem Zeitpunkt (performance.now()), für „seit dem Klick“.
    requests: function (pattern, since) {
      var list = resources(pattern).filter(function (e) { return !since || e.startTime >= since; });
      var events = [], running = 0, max = 0, seen = {};
      list.forEach(function (e) { events.push([e.startTime, 1]); events.push([e.responseEnd, -1]); seen[e.name] = true; });
      events.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      events.forEach(function (e) { running += e[1]; if (running > max) max = running; });
      return 'Abfragen ' + list.length + ', verschieden ' + Object.keys(seen).length + ', gleichzeitig höchstens ' + max;
    },

    // Zeitraum und Blätterleiste der Dienstliste
    range: function () {
      return 'Zeitraum ' + all('p-datepicker input').map(function (i) { return i.value; }).join(' bis ') +
        ' | ' + (text(document.querySelector('p-paginator .p-paginator-current')) || 'keine Blätterleiste');
    },
    // Zeilen der Dienstliste (breite Ansicht), je Zeile zwei Zeichen: Aufklappknopf o = bedienbar, X = gesperrt,
    // N = keiner; Einheit u = vorhanden, - = leer. Mit rights (Antwort von /rpt/api/me) ein drittes Zeichen:
    // d = Dienstplan mit 01_DISPONIEREN, l = ohne. Gesperrt sind in MA-Dienste die Zeilen mit l oder ohne Einheit.
    rows: function (rights) {
      var heads = all('p-table thead th').map(text), unit = heads.indexOf('Einheit'), plan = heads.indexOf('DP'), can = {};
      ((rights && rights.divisionRoles) || []).forEach(function (d) {
        if ((d.permissions || []).indexOf('01_DISPONIEREN') >= 0) can[d.name] = true;
      });
      var rows = all('p-table tbody tr').filter(function (r) { return r.children.length > 5; });
      return rows.length + ' Zeilen: ' + rows.map(function (r) {
        var b = r.querySelector('td button');
        return (!b ? 'N' : (b.disabled || b.classList.contains('p-disabled') ? 'X' : 'o')) +
          (text(r.children[unit]) ? 'u' : '-') + (rights ? (can[text(r.children[plan])] ? 'd' : 'l') : '');
      }).join(' ');
    },
    // Bereiche im Kopf der Dienstliste und wo der eigene steht
    panels: function () {
      var own = document.querySelector('#mpo-addons-ko');
      var stats = all('p-panel').filter(function (p) { return /^Statistik/.test(text(p.querySelector('.p-panel-header'))); })[0];
      return 'Portal-Bereiche: ' + all('p-panel').map(function (p) { return text(p.querySelector('.p-panel-header')); }).join(' / ') +
        ' | eigene ' + all('.mpo-addons-ko').length + (own && stats ? ', nach Statistik ' + (own.parentNode.previousElementSibling === stats.parentNode) : '');
    },
    // Zustand des Bereichs „Kolleg*innen“ (D2). Namen und Dienstnummern erscheinen nur maskiert.
    ko: function () {
      var ko = document.querySelector('#mpo-addons-ko');
      if (!ko) return 'kein Bereich';
      var rows = all('.mpo-addons-ko-table tbody tr', ko);
      return [
        text(ko.querySelector('.p-panel-header > span')),
        ko.querySelector('.mpo-addons-ko-content').hidden ? 'zu' : 'offen',
        'Berechnen ' + (ko.querySelector('.mpo-addons-ko-run').disabled ? 'gesperrt' : 'bedienbar'),
        'Fortschritt „' + text(ko.querySelector('.mpo-addons-ko-progress')) + '“',
        'Hinweis „' + text(ko.querySelector('.mpo-addons-ko-note')) + '“',
        rows.length + ' Zeilen' + (rows.length ? ': ' + rows.map(function (tr) {
          return slice.call(tr.children).map(function (td, i) { return i < 2 ? mask(text(td)) : text(td); }).join(' | ');
        }).join(' ; ') : '')
      ].join(', ');
    },

    // Für Bildschirmfotos: Namen und Tabelleninhalte unkenntlich machen (bis zum Neuladen oder blur(false))
    blur: function (on) {
      var old = document.getElementById('mpo-live-blur');
      if (old) old.parentNode.removeChild(old);
      if (on === false) return 'scharf';
      var st = document.createElement('style');
      st.id = 'mpo-live-blur';
      st.textContent = 'p-table tbody td, .mpo-addons-ko-table tbody td:nth-child(-n+2), p-autocomplete input, app-user-info { filter: blur(7px) !important; }';
      document.head.appendChild(st);
      return 'unkenntlich';
    }
  };

  window.__mpoLive = live;
})();
