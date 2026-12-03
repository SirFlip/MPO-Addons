// Modul E1: Knopf „Heute“ in der Tagesauswahl der Event-Seite (RPT und MPO).
// Links vor dem Zurück-Knopf der Tagesauswahl steht ein Knopf „Heute“, der auf den heutigen Subtag springt: den
// Subtag, in dessen Zeitspanne der jetzige Augenblick fällt. Gesperrt (mit Tooltip), wenn der heutige Subtag schon
// ausgewählt ist, wenn heute nicht zum Event gehört oder solange die Subtage unbekannt sind. Der Zustand folgt dem
// Wechsel des Subtags und wird einmal pro Minute neu bestimmt (keine Abfrage). Einstellung events_today in
// core/fields.js. Spec: Issue #8.
//
// Datenquelle (nur lesend): Die Subtage samt Zeitspanne (days: id, position, startTime, endTime) stehen in der
// Antwort, mit der das Portal das Event lädt: RPT GET /rpt/api/event/{id} über XMLHttpRequest, MPO
// GET /rpt/api/event/{id}?personnelCapacityOnly=true über fetch. Das Modul liest sie mit und startet darum auf allen
// Seiten von MPO und RPT. Fehlt die Antwort (Seite direkt geladen und das Portal war schneller), liest das Modul
// einmal die Liste im Auswahlfeld („Tag N - Wt TT.MM.JJJJ“); dann gilt das Kalenderdatum als Näherung.
// Der Sprung bedient das Auswahlfeld des Portals wie von Hand: aufklappen, Eintrag anklicken. Das Portal lädt dabei
// den Subtag neu, wie bei eigener Auswahl; geschrieben wird nichts.
//
// Am Live-System angesehen (2026-12-03):
// - Tagesauswahl: p-button (pi-chevron-left), p-select, p-button (pi-chevron-right) als Geschwister, in beiden
//   Teilen gleich und auf allen Tabs der Event-Seite im RPT. Die Pfeilknöpfe sind p-button-text p-button-icon-only.
// - Das Auswahlfeld rendert beim Aufklappen alle Subtage auf einmal (92 bei einem Quartal), die Liste hängt über
//   aria-controls am Label. Escape oder ein zweiter Klick klappt zu. Nach einem Eintrag lädt das Portal den Subtag
//   und blendet die Liste erst danach aus (über 1 s); im RPT hängt die Liste nicht im p-select.
// - Der Tab „Übersicht“ im RPT hat im Feld „Tage“ eine zweite Tagesauswahl (Behälter nicht rechtsbündig); dort
//   kommt kein Knopf hin.
// - Ausgewählter Subtag: Im RPT zieht dayId in der Adresse mit, in MPO bleibt day nach einer Auswahl über die Liste
//   stehen. Maßgeblich ist darum der Text des Auswahlfelds („Tag N“ = position).
(function () {
  var PAGE_RE = /^\/(?:rpt\/planning\/event\/detail|mpo\/rpt\/mpoevent)\/([0-9a-f-]{36})(?:\/|$)/i;
  var EVENT_RE = /(?:^|\/)api\/event\/([0-9a-f-]{36})\/?(?:[?#]|$)/i;
  var CLS = 'mpo-addons-today';
  var BUSY = 'mpo-addons-today-busy'; // an <html>: aufgeklappte Auswahl bleibt unsichtbar, solange das Script klickt (base.css)
  var MINUTE = 60000;
  var ANIMATION_MS = 400; // Einblend-Animation des Portals (300 ms) plus Reserve; davor nimmt ein Eintrag den Klick schlecht an
  var RELEASE_MAX = 5000; // so lange höchstens bleibt die Liste nach dem Zuklappen unsichtbar
  var LIST_WAIT = 2000;   // so lange darf das Portal nach dem Erscheinen der Tagesauswahl das Event noch liefern
  var TIPS = {
    go: 'Zum heutigen Subtag springen',
    here: 'Heute ist bereits ausgewählt',
    out: 'Heute gehört nicht zu diesem Event',
    unknown: 'Subtage werden geladen'
  };

  var daysByEvent = {}; // eventId -> [{ position, start, end }] (ms), nur im Arbeitsspeicher
  var listTried = {};   // eventId -> true: Rückweg über die Liste ist eingeplant oder gelaufen
  var buttons = [];     // eingefügte Knöpfe, die auf neue Subtage warten

  function eventId() {
    var m = PAGE_RE.exec(location.pathname);
    return m ? m[1].toLowerCase() : null;
  }

  function fromResponse(data) {
    if (!data || !Array.isArray(data.days)) return null;
    var out = [];
    data.days.forEach(function (d) {
      var s = Date.parse(d && d.startTime), e = Date.parse(d && d.endTime);
      if (d && typeof d.position === 'number' && !isNaN(s) && !isNaN(e)) out.push({ position: d.position, start: s, end: e });
    });
    return out;
  }

  // Ein leeres Ergebnis (Format geändert, nichts erkannt) gilt als unbekannt, nicht als „heute nicht im Event“.
  function learn(id, days) {
    if (!id || !days || !days.length) return;
    daysByEvent[id.toLowerCase()] = days;
    buttons.slice().forEach(function (b) { b.update(); });
  }

  // Text eines Eintrags oder des Auswahlfelds: „Tag 64 - Do 03.12.2026“ (im RPT bei einstelligen Tagen „Tag 1  - …“).
  function position(text) {
    var m = /Tag\s*(\d+)/.exec(text || '');
    return m ? +m[1] : null;
  }
  function dayFromText(text) {
    var p = position(text), m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text || '');
    if (p === null || !m) return null;
    var start = new Date(+m[3], +m[2] - 1, +m[1]);
    var end = new Date(+m[3], +m[2] - 1, +m[1] + 1);
    return { position: p, start: start.getTime(), end: end.getTime() };
  }

  function todayOf(days, now) {
    for (var i = 0; i < days.length; i++) {
      if (days[i].start <= now && now < days[i].end) return days[i];
    }
    return null;
  }

  function labelOf(sel) { return sel.querySelector('.p-select-label'); }
  function optionsOf(sel) {
    var lab = labelOf(sel), id = lab && lab.getAttribute('aria-controls');
    var list = id ? document.getElementById(id) : null;
    var found = list ? list.querySelectorAll('[role="option"]') : [];
    return found.length ? found : sel.querySelectorAll('[role="option"]');
  }

  // Auswahlfeld unsichtbar aufklappen, cb(options) nach der Animation; danach zuklappen, sofern cb nicht selbst
  // einen Eintrag angeklickt hat (Rückgabe von cb: true). Rückgabe false: nicht gestartet. Nach dem Eintrag meldet MPO noch kurz aria-expanded="true": ein
  // Klick zum Zuklappen würde die Liste dann wieder öffnen (live 2026-12-03).
  function withOptions(sel, cb) {
    var lab = labelOf(sel), root = document.documentElement;
    // Hat jemand die Liste selbst offen, nicht dazwischenfunken.
    if (!lab || root.classList.contains(BUSY) || lab.getAttribute('aria-expanded') === 'true') return false;
    var focused = document.activeElement, tries = 0, overlay = null;
    function expanded() { return lab.getAttribute('aria-expanded') === 'true'; }
    // Das Overlay hängt im RPT nicht im p-select (in MPO schon): beim Aufklappen merken, dann auf sein Ende warten.
    function gone() { return !(overlay && root.contains(overlay)) && !optionsOf(sel).length; }
    function done(picked) {
      if (!picked && expanded()) sel.click();
      var waited = 0;
      // Nach einem Eintrag lädt das Portal den Subtag und blendet die Liste erst danach aus (live über 1 s): so
      // lange unsichtbar halten, höchstens RELEASE_MAX.
      (function release() {
        if (!gone() && (waited += 50) < RELEASE_MAX) { setTimeout(release, 50); return; }
        root.classList.remove(BUSY);
        if (document.activeElement === lab) {
          if (focused && focused !== document.body && focused.focus && root.contains(focused)) focused.focus({ preventScroll: true });
          else lab.blur();
        }
      })();
    }
    function wait() {
      var opts = optionsOf(sel);
      if (opts.length) {
        overlay = opts[0].closest('.p-select-overlay') || opts[0].parentNode;
        setTimeout(function () {
          var picked = false;
          try { picked = cb(optionsOf(sel)) === true; } catch (err) { MPO.error('E1', err); }
          done(picked);
        }, ANIMATION_MS);
        return;
      }
      if (++tries > 60) { done(); return; }
      setTimeout(wait, 25);
    }
    root.classList.add(BUSY);
    lab.focus({ preventScroll: true }); // sonst scrollt der Browser beim Aufklappen zur Auswahl
    if (!expanded()) sel.click();
    wait();
    return true;
  }

  function attach(sel) {
    var left = sel.previousElementSibling, right = sel.nextElementSibling;
    if (!PAGE_RE.test(location.pathname)) return;
    if (!left || !right || !left.querySelector('.pi-chevron-left') || !right.querySelector('.pi-chevron-right')) return;
    // Nur die Tagesauswahl oben rechts (Behälter rechtsbündig), nicht die im Feld „Tage“ des Tabs „Übersicht“.
    if (!sel.parentNode.classList.contains('justify-end')) return;
    if (left.previousElementSibling && left.previousElementSibling.classList.contains(CLS)) return;

    var btn = MPO.el('button', { type: 'button', 'class': 'p-button p-component p-button-text ' + CLS + '-button' },
      [MPO.el('span', { 'class': 'p-button-label', text: 'Heute' })]);
    // Tooltip am Rahmen: ein gesperrter Knopf bekommt selbst keine Mausereignisse.
    var wrap = MPO.el('span', { 'class': CLS }, [btn]);
    var target = null, timer = null;

    function update() {
      if (!document.documentElement.contains(sel)) { stop(); return; }
      var id = eventId(), days = id ? daysByEvent[id] : null;
      var today = days ? todayOf(days, Date.now()) : null;
      var chosen = position(labelOf(sel) ? labelOf(sel).textContent : '');
      var state = !days || chosen === null ? 'unknown' : !today ? 'out' : today.position === chosen ? 'here' : 'go';
      target = state === 'go' ? today.position : null;
      btn.disabled = state !== 'go';
      wrap.setAttribute('data-mpo-addons-state', state);
      wrap.title = TIPS[state];
      btn.title = TIPS[state];
      if (state === 'unknown' && !days && id && !listTried[id]) readListLater(id);
    }
    // Einmal je Event; ist die Liste gerade offen (jemand wählt selbst), später noch einmal versuchen.
    function readListLater(id) {
      listTried[id] = true;
      setTimeout(function () {
        if (eventId() !== id || daysByEvent[id] || !document.documentElement.contains(sel)) { delete listTried[id]; return; }
        var started = withOptions(sel, function (opts) {
          var days = [];
          Array.prototype.forEach.call(opts, function (o) { var d = dayFromText(o.textContent); if (d) days.push(d); });
          if (!daysByEvent[id]) learn(id, days);
        });
        if (started === false) readListLater(id);
      }, LIST_WAIT);
    }
    function stop() {
      if (timer) clearInterval(timer);
      timer = null;
      mo.disconnect();
      var i = buttons.indexOf(me);
      if (i >= 0) buttons.splice(i, 1);
    }

    btn.addEventListener('click', function () {
      update();
      if (target === null) return;
      var want = target;
      withOptions(sel, function (opts) {
        var hit = null;
        Array.prototype.forEach.call(opts, function (o) { if (!hit && position(o.textContent) === want) hit = o; });
        if (hit) { hit.click(); return true; }
        MPO.warn('E1: Subtag ' + want + ' nicht im Auswahlfeld gefunden');
        return false;
      });
    });

    var me = { update: update };
    var mo = new MutationObserver(function () { update(); });
    mo.observe(sel, { childList: true, subtree: true, characterData: true });
    buttons.push(me);
    timer = setInterval(update, MINUTE);
    left.parentNode.insertBefore(wrap, left);
    update();
  }

  // Sofort mitlesen, nicht erst nach der Einstellung: Das Portal fragt das Event gleich beim Seitenwechsel ab.
  var stopReading = MPO.readAlong(function (url, method) {
    var m = method === 'GET' && EVENT_RE.exec(url);
    if (!m) return null;
    var id = m[1];
    return function (data) {
      if (data && String(data.id || '').toLowerCase() === id.toLowerCase()) learn(id, fromResponse(data));
    };
  });

  MPO.settings.get('events_today').then(function (on) {
    if (!on) { stopReading(); return; }
    MPO.observe('p-select', attach);
  });
})();
