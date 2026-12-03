// Modul K2: Live-Suche in der Kursliste auf „Kurse suchen“ (/mpo/training/courses) und
// „Meine Kurse“ (/mpo/training/mycourses). Beide Seiten zeigen dieselbe Komponente
// (app-courseview > p-table), je Kurs eine Kopfzelle td.rowHeader (Titel, Untertitel) und eine Datenzeile.
//
// Das Portal lädt alle Kurse auf einmal, im DOM stehen aber nur die Zeilen der aktuellen Listenseite, und an die
// Angular-Tabelle kommt ein Userscript nicht heran. Darum liest das Modul die Antwort der Portal-Suche mit
// (fetch der Seite, nur lesend, kein eigener Request) und zeigt, solange im Suchfeld Text steht, die passenden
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
  var enabled = true;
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
  // Angular ruft fetch erst beim Request auf, der Wrapper greift also auch, wenn er nach dem Start der App kommt.
  var pw = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  var origFetch = pw.fetch, tap = null;

  function tapped(input) {
    var p = origFetch.apply(pw, arguments);
    try {
      var k = enabled ? kindBy('api', typeof input === 'string' ? input : String((input && input.url) || '')) : null;
      if (k) {
        loading[k] = (loading[k] || 0) + 1;
        schedule();
        p.then(function (r) { return r && r.ok ? r.clone().json() : null; }).then(function (list) {
          loading[k]--;
          if (Array.isArray(list)) data[k] = list;
          schedule();
        }, function () { loading[k]--; schedule(); });
      }
    } catch (err) { MPO.warn('Kurssuche: Antwort konnte nicht mitgelesen werden', err); }
    return p;
  }

  if (typeof origFetch === 'function') {
    try {
      tap = typeof exportFunction === 'function' ? exportFunction(tapped, pw) : tapped; // Firefox: Funktion an die Seite übergeben
      pw.fetch = tap;
    } catch (err) { tap = null; MPO.warn('Kurssuche: fetch der Seite nicht erreichbar, es wird nur die sichtbare Listenseite gefiltert', err); }
  }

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
    if (!on) {
      enabled = false;
      try { if (tap && pw.fetch === tap) pw.fetch = origFetch; } catch (err) { /* Wrapper bleibt wirkungslos stehen */ }
      return;
    }
    MPO.observe('app-courseview p-table', attach);
  });
})();
