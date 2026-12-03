// Modul D2: Bereich „Kolleg*innen“ in „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO).
// Dritter aufklappbarer Bereich nach „Filter für Personalposition“ und „Statistik“, im Aufbau der Portal-Bereiche.
// „Berechnen“ in der Titelleiste fragt für jede Einheit der geladenen Dienste die Besetzung ab und zeigt je
// Kolleg*in die gemeinsamen Dienste und Stunden. Ohne Klick stellt das Modul keine Abfrage.
// Einstellung duties_colleagues in core/fields.js. Spec: Issue #2, dieses Modul ist Ticket #3 (einfache Übersicht).
//
// Datenquellen (nur lesend):
// - Dienste: mitgelesen (MPO.readAlong) aus GET …/api/shift/self bzw. …/api/shift/employee/{id}. Je Dienst eine
//   Liste normUnitsOfEvent (Personalpositionen); eine Zeile der Portal-Tabelle ist eine Personalposition eines
//   Dienstes. Das Modul startet deshalb auf allen Seiten von MPO und RPT: Das Portal fragt die Dienste sofort beim
//   Seitenwechsel ab, das Mitlesen muss dann schon laufen. Fehlt die Antwort trotzdem (Seite direkt geladen und das
//   Portal war schneller), löst „Berechnen“ den Knopf „Daten neu laden“ des Portals aus.
// - Eltern-Einheiten: mitgelesen aus POST …/api/normunitofevent/ids. Hier nur gemerkt; ihren Namen brauchen erst
//   die Spalte „Einheiten“ und der Filter „Normeinheit“ (spätere Tickets).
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
(function () {
  var PATH_RE = /^\/(rpt\/workingtime\/employeeshifts|mpo\/rpt\/mpoemployeeshifts)(\/|$)/i;
  var ID = 'mpo-addons-ko';

  var SHIFTS_RE = /(?:^|\/)api\/shift\/(?:self|employee\/[^\/?#]+)(?:[?#]|$)/i;
  var UNITS_RE = /(?:^|\/)api\/normunitofevent\/ids\/?(?:[?#]|$)/i;
  var STAFFING_API = '/rpt/api/normunitofevent/parent/';
  var PARALLEL = 4;
  var RELOAD_WAIT = 5000; // so lange darf das Portal nach „Daten neu laden“ brauchen, bis es die Dienste abfragt

  var open = false;  // aufgeklappt; bleibt über erneutes Rendern und Navigation ohne Neuladen erhalten
  var asked = false; // „Berechnen“ wurde schon einmal gedrückt: ab dann zeigt der Bereich ein Ergebnis
  var ui = null;     // der Bereich, einmal gebaut und bei Bedarf umgehängt

  var shifts = null;   // die mitgelesenen Dienste; null, solange keine gültige Antwort vorliegt
  var loading = 0;     // laufende Abfragen des Portals nach Diensten
  var waiting = null;  // Zeitgeber, solange „Berechnen“ auf Dienste wartet, die das Portal gerade lädt
  var units = {};      // id -> Eltern-Einheit, mitgelesen
  var staffing = {};   // parentId -> Besetzung der Einheit; nur im Arbeitsspeicher
  var queue = [];      // Einheiten, deren Besetzung noch abzufragen ist
  var active = 0;      // laufende eigene Abfragen (Besetzungen)

  function text(e) { return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }

  // ---- Dienste und Eltern-Einheiten mitlesen ---------------------------------------
  var stopReading = MPO.readAlong(function (url, method) {
    if (method === 'GET' && SHIFTS_RE.test(url)) {
      // Schon mit der Abfrage gelten die alten Dienste nicht mehr: Scheitert sie, bleibt keine Übersicht über
      // Dienste stehen, die das Portal nicht mehr zeigt (anderer Zeitraum, andere Mitarbeiter*in).
      loading++;
      shifts = null;
      update();
      return function (list) {
        loading--;
        if (Array.isArray(list)) shifts = list;
        if (waiting && !loading) {
          stopWaiting();
          if (shifts) { calculate(); return; } // sonst bleibt es bei einem Versuch, der Bereich sagt es
        }
        update();
      };
    }
    if (method === 'POST' && UNITS_RE.test(url)) {
      return function (list) {
        if (Array.isArray(list)) list.forEach(function (u) { if (u && u.id) units[u.id] = u; });
      };
    }
    return null;
  });

  // ---- Rechnung ------------------------------------------------------------------
  function employeeOf(position) {
    var a = position && position.shiftAssignment, e = a && a.employment && a.employment.employee;
    return e && e.id ? e : null;
  }

  // Eine Zeile der Portal-Tabelle ist eine Personalposition eines Dienstes. Gerechnet wird nur über Zeilen mit
  // Eltern-Einheit; Dienste ohne Personalposition haben keine Einheit.
  function rowsOf(list) {
    var rows = [];
    (list || []).forEach(function (shift) {
      ((shift && shift.normUnitsOfEvent) || []).forEach(function (p) {
        if (!p || !p.parentId) return;
        var a = p.shiftAssignment || {}, person = employeeOf(p);
        var from = Date.parse(a.shiftStartTime || shift.startTime), to = Date.parse(a.shiftEndTime || shift.endTime);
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
  // Je Kolleg*in (employee.id, nicht Dienstnummer): Zeilen mit zeitlicher Überschneidung und deren Dauer.
  // Ohne die angezeigte Person, unbesetzte Personalpositionen und Material.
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
        var who = people[e.id] || (people[e.id] = { name: [e.lastName, e.firstName].filter(Boolean).join(', '), numbers: [], shifts: 0, ms: 0 });
        var number = a.employment.employmentNumber;
        if (number !== null && number !== undefined && who.numbers.indexOf(number) < 0) who.numbers.push(number);
        (spans[e.id] || (spans[e.id] = [])).push([from, to]);
      });
      Object.keys(spans).forEach(function (id) {
        people[id].shifts++;
        people[id].ms += unionLength(spans[id]);
      });
    });
    return Object.keys(people).map(function (id) { return people[id]; }).sort(function (a, b) {
      return b.shifts - a.shifts || b.ms - a.ms || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    });
  }
  // Stunden wie in der Statistik des Portals: zwei Nachkommastellen, Komma, Punkt als Tausendertrennzeichen
  function hours(ms) {
    var parts = (ms / 3600000).toFixed(2).split('.');
    return parts[0].replace(/\B(?=(\d{3})+$)/g, '.') + ',' + parts[1];
  }

  // ---- Besetzungen abfragen ---------------------------------------------------------
  function busy() { return active > 0 || queue.length > 0; }

  function pump() {
    while (active < PARALLEL && queue.length) fetchStaffing(queue.shift());
    update();
  }
  function fetchStaffing(id) {
    active++;
    MPO.api(STAFFING_API + encodeURIComponent(id)).then(function (list) {
      if (Array.isArray(list)) staffing[id] = list;
      else MPO.warn('Kolleg*innen: unerwartete Antwort für eine Besetzung');
    }, function (err) {
      MPO.warn('Kolleg*innen: Besetzung konnte nicht geladen werden', err);
    }).then(function () { active--; pump(); });
  }

  // ---- Bereich bauen und anzeigen ------------------------------------------------
  function build() {
    var el = MPO.el;
    var title = el('span', { class: 'font-bold' });
    var progress = el('span', { class: 'mpo-addons-ko-progress', 'aria-live': 'polite' });
    var run = el('button', { type: 'button', class: 'p-button p-component p-button-sm mpo-addons-ko-run', text: 'Berechnen',
      title: 'MPO-Addons: fragt die Besetzung jeder Einheit der geladenen Dienste ab',
      onclick: function (ev) { ev.stopPropagation(); calculate(); } });
    var icon = el('span', { class: 'pi pi-plus' });
    var toggle = el('button', { type: 'button', 'aria-controls': ID + '-content',
      class: 'p-panel-toggle-button p-button p-button-icon-only p-button-rounded p-button-secondary p-button-text p-component' }, [icon]);
    // wie im Portal (toggler="header"): ein Klick irgendwo in der Titelleiste klappt um
    var header = el('div', { class: 'p-panel-header mpo-addons-ko-header', onclick: function () { open = !open; update(); } }, [
      title, el('div', { class: 'p-panel-header-actions p-panel-icons-end mpo-addons-ko-actions' }, [progress, run, toggle])
    ]);
    var body = el('div', { class: 'p-panel-content mpo-addons-ko-body' });
    var content = el('div', { class: 'mpo-addons-ko-content', id: ID + '-content', role: 'region' }, [body]);
    var panel = el('div', { class: 'p-panel p-component p-panel-toggleable mpo-addons-ko', id: ID }, [header, content]);
    return { wrap: el('div', { class: 'mpo-addons-ko-wrap' }, [panel]), title: title, progress: progress, run: run,
      icon: icon, toggle: toggle, content: content, body: body, anchor: null, watch: null };
  }

  function table(people) {
    var el = MPO.el;
    function cell(value, numeric) { return el('td', { class: numeric ? 'mpo-addons-ko-num' : null, text: String(value) }); }
    return el('table', { class: 'mpo-addons-ko-table' }, [
      el('thead', null, [el('tr', null, [
        el('th', { text: 'Name' }), el('th', { text: 'DNr.' }),
        el('th', { class: 'mpo-addons-ko-num', text: 'Dienste', title: 'Gemeinsame Dienste' }),
        el('th', { class: 'mpo-addons-ko-num', text: 'Stunden', title: 'Gemeinsame Stunden' })
      ])]),
      el('tbody', null, people.map(function (p) {
        var numbers = p.numbers.slice().sort(function (a, b) { return a - b; }).join(', ');
        return el('tr', null, [cell(p.name), cell(numbers), cell(p.shifts, true), cell(hours(p.ms), true)]);
      }))
    ]);
  }
  function note(message) { return MPO.el('p', { class: 'mpo-addons-ko-note', text: message }); }

  // Der Bereich ist eine Funktion des Zustands: Eine Übersicht steht nur da, wenn für alle Zeilen der geladenen
  // Dienste die Besetzung vorliegt. Sonst gäbe es Zahlen, die unvollständig sind und vollständig aussehen.
  function update() {
    if (!ui) return;
    var rows = shifts ? rowsOf(shifts) : [], all = unitsOf(rows), gaps = missing(rows);
    ui.title.textContent = 'Kolleg*innen ' + (open ? 'ausblenden' : 'einblenden');
    ui.icon.className = 'pi ' + (open ? 'pi-minus' : 'pi-plus');
    ui.toggle.setAttribute('aria-expanded', String(open));
    ui.content.hidden = !open;
    ui.run.disabled = busy() || !!waiting;
    ui.progress.textContent = busy() ? (all.length - gaps.length) + ' von ' + all.length : '';

    var content = null;
    if (!asked || busy()) content = null;
    else if (waiting || loading) content = note('Die Dienste werden geladen …');
    else if (!shifts) content = note('Die Dienste konnten nicht mitgelesen werden. Im Portal „Daten neu laden“ wählen, danach noch einmal „Berechnen“.');
    else if (gaps.length) content = note('Für die geladenen Dienste fehlen Besetzungen. „Berechnen“ holt sie nach.');
    else {
      var people = overview(rows);
      content = people.length ? table(people) : note('In den geladenen Diensten war niemand in derselben Einheit eingeteilt.');
    }
    ui.body.textContent = '';
    if (content) ui.body.appendChild(content);
  }

  // Knopf „Daten neu laden“ des Portals in derselben Ansicht drücken, wie von Hand
  function reloadPortal() {
    var view = ui && ui.wrap.closest('app-employee-shift-list, lib-mpo-employee-shift-list');
    var icon = view && view.querySelector('.pi-refresh');
    var button = icon && icon.closest('button');
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }

  // „Berechnen“: aufklappen und abfragen, was für die geladenen Dienste noch fehlt. Sind keine Dienste mitgelesen,
  // lädt das Portal sie neu (dabei wird mitgelesen); eine eigene Abfrage der Dienste gibt es nicht.
  function calculate() {
    open = true;
    asked = true;
    if (busy() || waiting) { update(); return; }
    if (shifts) {
      queue = missing(rowsOf(shifts));
      pump();
      return;
    }
    // Warten, bevor das Portal neu lädt: Seine Abfrage kann schon im Klick enden (etwa wenn sie sofort scheitert).
    // Fragt das Portal in der Wartezeit gar nicht ab (oder ist nichts mitzulesen), endet das Warten mit einem Hinweis.
    waiting = setTimeout(function () {
      if (loading) return; // die Abfrage läuft noch, ihr Ende meldet sich selbst
      stopWaiting();
      update();
    }, RELOAD_WAIT);
    if (!loading && !reloadPortal()) stopWaiting();
    update();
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
    update();
  }

  MPO.settings.get('duties_colleagues').then(function (on) {
    if (!on) { stopReading(); return; }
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
      }
    });
  });
})();
