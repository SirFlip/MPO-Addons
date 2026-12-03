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

  var BASE = (document.currentScript && document.currentScript.src.replace(/\/test\/live\/helpers\.js.*$/, '')) || 'http://127.0.0.1:8765';
  function normName(s) {
    return String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  }
  function lastRequest(pattern) {
    var list = resources(pattern);
    return list.length ? list[list.length - 1].name : '';
  }
  // Der Filterbereich und seine Felder werden bei jedem Aufruf neu gesucht: MA-Dienste baut den Bereich beim
  // Neuladen der Dienste neu auf, festgehaltene Elemente zeigen dann auf den alten.
  function filterPanel() {
    return all('p-panel').filter(function (p) { return /^Filter/.test(text(p.querySelector('.p-panel-header'))); })[0] || null;
  }
  function filterBox(label) {
    var panel = filterPanel();
    var l = panel && all('label', panel).filter(function (x) { return text(x) === label; })[0];
    return l ? l.parentNode.querySelector('p-multiselect') : null;
  }
  // „X/Y“ aus der Blätterleiste, sonst „-“
  function pager() {
    var m = /von ([\d.]+) Eintr\S*,? \(([\d.]+) insgesamt\)/.exec(text(document.querySelector('p-paginator .p-paginator-current')));
    return m ? m[1] + '/' + m[2] : '-';
  }
  // Hinweis oder Zeilenzahl des Bereichs „Kolleg*innen“, kurz
  function koShort() {
    var ko = document.querySelector('#mpo-addons-ko');
    if (!ko) return 'kein Bereich';
    var hint = text(ko.querySelector('.mpo-addons-ko-note'));
    return hint ? 'Hinweis „' + hint.slice(0, 40) + '“' : all('.mpo-addons-ko-table tbody tr', ko).length + ' Zeilen';
  }

  // Eine Zeile von „Kolleg*innen“ ohne Namen, DNr. und Namen der Einheiten
  function koRow(tr) {
    var color = (/mpo-addons-ko-color-(\w+)/.exec(tr.className) || [])[1] || '?';
    var cell = function (c) { return text(tr.querySelector('.mpo-addons-ko-' + c)); };
    if (tr.classList.contains('mpo-addons-ko-more')) return color + ' Weitere ' + cell('name').replace(/\D/g, '') + ' | ' + cell('duties') + ' | ' + cell('hours');
    var counts = (cell('units').match(/\((\d+)\)/g) || []).map(function (n) { return +n.replace(/\D/g, ''); });
    var sum = counts.reduce(function (a, b) { return a + b; }, 0);
    return color + ' | ' + cell('duties') + ' | ' + cell('hours') + ' | E' + counts.join('+') + (sum === +cell('duties') ? '=' : '!');
  }

  var live = {
    mask: mask,
    wait: wait,

    // Vor dem Einfügen des Builds: A1 und das Abzeichen der eingefügten Kopie abschalten (live-test.md, Vorbereiten)
    prepare: function () {
      KEYS.forEach(function (k) { localStorage.setItem(k, 'false'); });
      // requests() zählt über Resource Timing; der Puffer fasst sonst nur 250 Einträge und schluckt dann still
      // alles Weitere (in #5 bei einem Lauf über 266 Einheiten aufgefallen)
      performance.setResourceTimingBufferSize(20000);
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
    // prepare() und inject() in einem: nach jedem Neuladen des Tabs der eine Aufruf nach dem Laden der Helfer
    start: function (base) {
      var prepared = live.prepare();
      return live.inject(base).then(function (msg) { return prepared + ' | ' + msg; });
    },
    // Navigation innerhalb der App ohne Neuladen, für Seiten ohne Menüeintrag (etwa die Event-Seite): Angular folgt
    // popstate. So läuft ein eingefügtes Script schon, wenn die Zielseite ihre Abfragen stellt (Mitlesen prüfen).
    go: function (path) {
      history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
      return wait(1500).then(function () { return 'auf ' + location.pathname; });
    },
    // Zeitverlauf rund um eine Handlung: fn() auslösen, dann n-mal alle ms Millisekunden festhalten, ob eine Auswahl
    // gerade unsichtbar bedient wird (B, Klasse mpo-addons-select-busy) und ob eine Liste im DOM ist (O). Ein
    // Endzustand allein zeigt nicht, ob eine Liste kurz sichtbar war: „sichtbar“ zählt die Ticks mit O ohne B.
    timeline: function (fn, ms, n) {
      ms = ms || 100; n = n || 30;
      var ticks = [], seen = 0, t0 = performance.now();
      if (fn) fn();
      var i = 0;
      return new Promise(function (resolve) {
        (function tick() {
          var b = document.documentElement.classList.contains('mpo-addons-select-busy');
          var o = !!document.querySelector('.p-select-overlay');
          if (o && !b) seen++;
          ticks.push(Math.round((performance.now() - t0) / 100) + ':' + (b ? 'B' : '-') + (o ? 'O' : ''));
          if (++i >= n) { resolve('sichtbar ' + seen + ' | ' + ticks.join(' ')); return; }
          setTimeout(tick, ms);
        })();
      });
    },
    // Wie ein Element unter der Maus wirkt, wenn kein Bildschirmfoto geht (Tab zeichnet nicht): was dort getroffen
    // wird (für den Tooltip: title am getroffenen Element oder einem Vorfahren), Höhe, Farbe, Deckkraft; mit like
    // als Vergleich (etwa der Pfeilknopf daneben).
    look: function (sel, like) {
      var e = typeof sel === 'string' ? document.querySelector(sel) : sel;
      if (!e) return 'nicht gefunden';
      var r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      var tipAt = hit; while (tipAt && !tipAt.title) tipAt = tipAt.parentElement;
      function style(x) { var c = getComputedStyle(x), b = x.getBoundingClientRect(); return 'h' + Math.round(b.height) + ' ' + c.color + ' op' + c.opacity; }
      return 'Treffer ' + (hit === e ? 'selbst' : hit && e.contains(hit) ? 'innen' : hit && hit.contains(e) ? 'Rahmen' : 'anderes') +
        ' | Tooltip ' + (tipAt ? 'ja' : 'keiner') + ' | ' + style(e) +
        (like ? ' | Vergleich ' + style(typeof like === 'string' ? document.querySelector(like) : like) : '');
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
        rows.length + ' Zeilen' + (rows.length ? ': ' + rows.map(koRow).join(' ; ') : '')
      ].join(', ');
    },
    // Je Zeile der Tabelle nur Struktur und Zahlen: Farbe (1–6, rest), Dienste, Stunden, Zahl der Einheiten und deren
    // Anzahlen, und ob sie zusammen „Dienste“ ergeben (=, sonst !); dazu „Weitere“ und die Sortierung
    koCheck: function () {
      var ko = document.querySelector('#mpo-addons-ko');
      if (!ko || !ko.querySelector('.mpo-addons-ko-table')) return 'keine Tabelle';
      var sorted = all('.mpo-addons-ko-table thead th[aria-sort=descending]', ko).map(text).join('');
      var flip = ko.querySelector('.mpo-addons-ko-flip');
      return 'sortiert ' + sorted + ', Weitere ' + (flip ? flip.getAttribute('aria-expanded') : '-') + ': ' +
        all('.mpo-addons-ko-table tbody tr', ko).map(koRow).join(' ; ');
    },
    // Kreis und Balken von „Kolleg*innen“ (D2 #7), nur Zahlen und Farbnummern: Ansicht und Umschalter, Stücke mit
    // Farben, Abweichung der Winkel von den Werten der eingeklappten Tabelle (Grad), Text in der Mitte, Balkenbreiten,
    // Lage und Größe von Tabelle und Ring, und was hervorgehoben ist. Deckkraft und Verschiebung werden mit
    // abgeschalteten Übergängen gemessen: Zeichnet der Tab nicht (live-test.md, „Tab zeichnet nicht“), bleiben
    // Übergänge sonst auf ihrem Startwert stehen.
    koChart: function () {
      var ko = document.querySelector('#mpo-addons-ko');
      if (!ko || !ko.querySelector('.mpo-addons-ko-table')) return 'keine Tabelle';
      var views = ko.querySelector('.mpo-addons-ko-views');
      var pressed = views ? all('button', views).filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; }).map(text).join('') : '-';
      var ring = ko.querySelector('.mpo-addons-ko-chart'), table = ko.querySelector('.mpo-addons-ko-table');
      var box = function (e) { var r = e.getBoundingClientRect(); return 'x' + Math.round(r.x) + ' y' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); };
      var colorOf = function (e) { return (/mpo-addons-ko-color-(\w+)/.exec(e.getAttribute('class')) || [])[1] || '?'; };
      var hot = all('.mpo-addons-ko-hot', ko).map(function (e) { return e.tagName.toLowerCase() + ':' + e.getAttribute('data-mpo-addons-place'); });
      var out = ['Ansicht ' + pressed + ' (Umschalter ' + (views && !views.hidden ? 'sichtbar' : 'verborgen') + ')', 'Tabelle ' + box(table)];
      if (ring) {
        var slices = all('.mpo-addons-ko-slice', ring);
        // Werte der eingeklappten Tabelle in der aktuellen Sortierung: die ersten sechs und „Weitere“
        var key = text(ko.querySelector('th[aria-sort=descending]')) === 'Stunden' ? 'hours' : 'duties';
        var number = function (s) { return +s.replace(/\./g, '').replace(',', '.'); };
        var values = all('.mpo-addons-ko-table tbody tr', ko).filter(function (tr) {
          return tr.classList.contains('mpo-addons-ko-more') || !/color-rest/.test(tr.className);
        }).map(function (tr) { return number(text(tr.querySelector('.mpo-addons-ko-' + key))); });
        var total = values.reduce(function (a, b) { return a + b; }, 0);
        var angle = function (p) { var n = p.getAttribute('d').match(/-?[\d.]+/g).map(Number); return (Math.atan2(n[0] - 100, 100 - n[1]) * 180 / Math.PI + 360) % 360; };
        var starts = slices.map(angle);
        var off = slices.length < 2 ? 0 : Math.max.apply(null, starts.map(function (s, i) {
          return Math.abs((starts[(i + 1) % starts.length] - s + 360) % 360 - values[i] / total * 360);
        }));
        slices.forEach(function (s) { s.style.transition = 'none'; });
        var looks = slices.map(function (s) { var cs = getComputedStyle(s); return cs.opacity + (cs.transform !== 'none' && !/0, 0\)$/.test(cs.transform) ? '+' : ''); });
        slices.forEach(function (s) { s.style.transition = ''; });
        var tableBox = table.getBoundingClientRect(), ringBox = ring.getBoundingClientRect();
        out.push('Ring ' + box(ring) + (ringBox.y >= tableBox.bottom - 1 ? ' unter' : ' neben') + ' der Tabelle',
          'Stücke ' + slices.length + ' (' + slices.map(colorOf).join(' ') + ') nach ' + key + ', Winkel ±' + off.toFixed(3),
          'Mitte „' + all('text', ring).map(text).join(' / ') + '“',
          'Deckkraft je Stück (+ hervorgetreten) ' + looks.join(' '));
      }
      var bars = all('.mpo-addons-ko-bar', ko);
      if (bars.length) out.push('Balken ' + bars.length + ': ' + bars.map(function (b) { return b.style.width; }).join(' '));
      out.push('hervorgehoben ' + (hot.join(' ') || '-'));
      return out.join(' | ');
    },
    // Mitte eines Kreisstücks in Fensterkoordinaten (CSS-Pixel), für eine echte Mausbewegung mit dem Browser-Werkzeug
    koPoint: function (place) {
      var ring = document.querySelector('#mpo-addons-ko .mpo-addons-ko-chart');
      var slice = ring && ring.querySelector('.mpo-addons-ko-slice[data-mpo-addons-place="' + place + '"]');
      if (!slice) return 'kein Stück ' + place;
      var n = slice.getAttribute('d').match(/-?[\d.]+/g).map(Number);
      var from = Math.atan2(n[0] - 100, 100 - n[1]), to = Math.atan2(n[7] - 100, 100 - n[8]);
      if (to <= from) to += 2 * Math.PI;
      var mid = slice.getAttribute('d').split('M').length > 2 ? 0 : (from + to) / 2, r = ring.getBoundingClientRect(), k = r.width / 200;
      return Math.round(r.x + (100 + 72 * Math.sin(mid)) * k) + ',' + Math.round(r.y + (100 - 72 * Math.cos(mid)) * k);
    },

    // ---- Code und große Antworten aus dem Tab holen (test/live/serve.py legt sie in test/live/portal-src/ ab) ----
    save: function (name, content) {
      return fetch(BASE + '/save/' + name, { method: 'POST', body: content }).then(function (r) {
        return r.ok ? 'gespeichert ' + name + ' (' + content.length + ' Zeichen)' : 'nicht gespeichert: HTTP ' + r.status;
      });
    },
    // Alle von der Seite geladenen JS-Dateien, deren Text zum Muster passt (etwa /normUnitsOfEvent/), ablegen
    bundles: function (pattern) {
      var urls = resources(/\.js(\?|$)/).map(function (e) { return e.name; }).filter(function (u) { return u.indexOf(location.origin) === 0; });
      return Promise.all(urls.map(function (u) {
        return fetch(u).then(function (r) { return r.text(); }).then(function (t) {
          return pattern.test(t) ? live.save(u.replace(/^.*\//, '').replace(/\?.*$/, ''), t).then(function () { return u.replace(/^.*\//, ''); }) : null;
        });
      })).then(function (names) {
        var hit = names.filter(Boolean);
        return 'JS-Dateien ' + urls.length + ', passend ' + hit.length + ': ' + hit.join(' ');
      });
    },

    // Gerüst eines Elements vor dem Bau eines Fixtures: Tags, eigene Klassen (ohne ng-…), Texte maskiert mit Länge;
    // „_“ markiert Leerzeichen am Rand (das Portal hat Werte mit Leerzeichen am Ende). Volle Ausgabe in live.last.
    shape: function (target, depth) {
      var root = typeof target === 'string' ? document.querySelector(target) : target;
      function walk(e, d) {
        var cls = typeof e.className === 'string' ? e.className.split(/\s+/).filter(function (c) { return c && !/^ng-|^pc\d/.test(c); }).slice(0, 4) : [];
        var kids = slice.call(e.children).filter(function (c) { return !/^(svg|path)$/i.test(c.tagName); });
        var own = slice.call(e.childNodes).filter(function (n) { return n.nodeType === 3 && n.data.trim(); }).map(function (n) {
          return '“' + (/^\s/.test(n.data) ? '_' : '') + mask(n.data.trim()) + (/\s$/.test(n.data) ? '_' : '') + '”' + n.data.trim().length;
        }).join('');
        return e.tagName.toLowerCase() + (cls.length ? '.' + cls.join('.') : '') + own +
          (kids.length ? (d >= (depth || 6) ? '[…]' : '[' + kids.map(function (c) { return walk(c, d + 1); }).join(',') + ']') : '');
      }
      live.last = root ? walk(root, 0) : 'nicht gefunden';
      return live.last.length > 900 ? live.last.slice(0, 900) + ' …(' + live.last.length + ', Rest in __mpoLive.last)' : live.last;
    },

    // ---- MA-Dienste: die angemeldete Person wählen ------------------------------------
    // Tippt den Nachnamen aus /rpt/api/me ins Auswahlfeld und klickt die Treffer mit Vor- und Nachnamen der Reihe
    // nach, bis die Abfrage shift/employee/{id} die eigene employeeId trägt (es gibt Namensgleiche).
    pickSelf: function () {
      var me, tries = 0;
      function type() {
        var input = document.querySelector('p-autocomplete input');
        input.focus();
        input.select();
        document.execCommand('insertText', false, me.name.split('.')[1]);
        return wait(3000);
      }
      function candidates() {
        var parts = me.name.split('.').map(normName);
        return all('li[role=option]').filter(function (o) {
          var t = normName(o.textContent);
          return t.indexOf(parts[0]) >= 0 && t.indexOf(parts[1]) >= 0;
        });
      }
      function attempt() {
        return type().then(function () {
          var found = candidates();
          if (tries >= found.length) return 'eigene Person nicht gefunden (Treffer ' + found.length + ')';
          found[tries].click();
          tries++;
          return wait(3000).then(function () {
            if (lastRequest(/api\/shift\/employee\//).indexOf(me.employeeId) >= 0) return 'eigene Person gewählt (Treffer ' + tries + ' von ' + found.length + ')';
            return attempt();
          });
        });
      }
      return fetch('/rpt/api/me').then(function (r) { return r.json(); }).then(function (m) {
        me = m;
        live.me = m;
        return attempt();
      });
    },

    // ---- Filter des Portals bedienen ---------------------------------------------
    // Klappt den Filterbereich auf, öffnet die Auswahlliste des Feldes und klickt die Optionen mit diesen Nummern
    // (Klick schaltet um). Liefert Zahl der Optionen, Blätterleiste und Zustand des Bereichs „Kolleg*innen“.
    // Offene Listen schließen sich per Script nicht verlässlich; das stört weder Portal noch Modul.
    filter: function (label, indices) {
      var panel = filterPanel();
      if (!panel) return Promise.resolve('kein Filterbereich');
      var container = panel.querySelector('.p-panel-content-container');
      if (container && getComputedStyle(container).display === 'none') panel.querySelector('.p-panel-header').click();
      var box = filterBox(label);
      if (!box) return Promise.resolve('kein Feld ' + label);
      var opened = box.querySelectorAll('li[role=option]').length ? Promise.resolve() :
        (box.querySelector('.p-multiselect-label-container').click(), wait(400));
      return opened.then(function () {
        var options = all('li[role=option]', box);
        (indices || []).forEach(function (i) { if (options[i]) options[i].click(); });
        return wait(500).then(function () {
          return label + ' (' + options.length + ' Optionen) | Liste ' + pager() + ' | ' + koShort();
        });
      });
    },
    // Jeden Wert jedes genannten Filters einzeln wählen und wieder abwählen. Dauert länger als das Browser-Werkzeug
    // wartet: starten mit __mpoLive.sweep([...]).then(function (x) { window.__x = x; }) und __x später lesen.
    // Abweichungen zählt, wo der Bereich einen Hinweis statt einer Übersicht zeigt (außer „niemand“).
    sweep: function (labels) {
      var out = [], steps = 0, odd = 0;
      return labels.reduce(function (chain, label) {
        return chain.then(function () { return live.filter(label, []); }).then(function (first) {
          var n = +(/\((\d+) Optionen\)/.exec(first) || [0, 0])[1], part = [];
          var inner = Promise.resolve();
          for (var i = 0; i < n; i++) {
            (function (k) {
              inner = inner.then(function () { return live.filter(label, [k]); }).then(function (r) {
                steps++;
                var state = r.split(' | ').slice(1).join(' ');
                if (/Hinweis/.test(state) && !/niemand/.test(state)) odd++;
                part.push(k + ':' + state.replace('Liste ', '').replace(/ Zeilen/, 'z'));
                return live.filter(label, [k]);
              });
            })(i);
          }
          return inner.then(function () { out.push(label + ': ' + part.join(',')); });
        });
      }, Promise.resolve()).then(function () {
        live.last = 'Schritte ' + steps + ', mit Hinweis ' + odd + ' || ' + out.join(' || ');
        return live.last;
      });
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
