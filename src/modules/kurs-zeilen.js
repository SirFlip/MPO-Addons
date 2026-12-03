// Modul K3: Zeilen pro Seite in der Kursliste („Kurse suchen“, „Meine Kurse“).
// Das Portal beginnt immer mit 10 Zeilen und bietet 10, 20, 50, 100 an. Das Modul wählt beim Erscheinen der
// Tabelle den eingestellten Wert in der Auswahl der Blätterleiste (p-paginator p-select), so wie man es von
// Hand täte: aufklappen, Eintrag anklicken. Je Tabelle einmal; wer danach selbst umstellt, behält seinen Wert.
// Einstellung courses_rows in core/fields.js ("0" = Portal-Standard, nichts tun).
//
// Am Live-System (PrimeNG mit p-motion, 2026-11-30) ausgemessen, darum die Reihenfolge unten:
// - Bei leerer Tabelle ist die Auswahl deaktiviert (Klasse p-disabled) und nimmt keinen Klick an.
// - Beim Aufklappen setzt PrimeNG den Fokus in die Auswahl, der Browser scrollt dabei zu ihr hin. Liegt der Fokus
//   schon dort (vorher selbst gesetzt, mit preventScroll), bleibt die Seite stehen.
// - Die Einträge hängen nicht verlässlich unterhalb von p-select; die Liste ist über aria-controls zu finden.
// - Nach dem Umstellen scrollt das Portal zum Tabellenanfang; beim Laden der Seite soll sie aber oben bleiben.
// - Ein Klick auf einen Eintrag während der Einblend-Animation (300 ms) stellt zwar um, lässt die Auswahl aber
//   im Zustand „aufgeklappt“ zurück. Darum erst nach der Animation klicken.
(function () {
  var PATH_RE = /^\/mpo\/training\/(courses|mycourses)\/?$/i;
  var BUSY = 'mpo-addons-rows-busy'; // an <html>: aufgeklappte Auswahl bleibt unsichtbar, solange das Script klickt (base.css)
  var ANIMATION_MS = 400; // Wartezeit: Animation des Portals (300 ms) plus Reserve

  function label(sel) {
    var l = sel.querySelector('.p-select-label');
    return l ? l.textContent.trim() : '';
  }
  function options(sel, lab) {
    var id = lab.getAttribute('aria-controls');
    var list = id ? document.getElementById(id) : null;
    var found = list ? list.querySelectorAll('[role="option"]') : [];
    return found.length ? found : sel.querySelectorAll('[role="option"]');
  }

  // Merkt die Scroll-Positionen über der Auswahl. hold() setzt sie bei jedem Scrollen zurück, bis release() kommt.
  function scrollKeeper(from) {
    var kept = [];
    for (var e = from.parentElement; e; e = e.parentElement) kept.push({ e: e, top: e.scrollTop, left: e.scrollLeft });
    function restore() {
      kept.forEach(function (k) {
        if (k.e.scrollTop !== k.top) k.e.scrollTop = k.top;
        if (k.e.scrollLeft !== k.left) k.e.scrollLeft = k.left;
      });
    }
    return {
      hold: function () { window.addEventListener('scroll', restore, true); },
      release: function () { restore(); window.removeEventListener('scroll', restore, true); }
    };
  }

  // cb läuft, sobald die Auswahl bedienbar ist, auch wenn das erst nach einer späteren Suche ist.
  function whenUsable(sel, cb) {
    function usable() { return !!label(sel) && !sel.classList.contains('p-disabled'); }
    if (usable()) { cb(); return; }
    var mo = new MutationObserver(function () {
      if (!usable()) return;
      mo.disconnect();
      cb();
    });
    mo.observe(sel, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true, characterData: true });
  }

  // Nicht dazwischenfunken, solange jemand tippt (der Fokus würde kurz wandern) oder die Live-Suche (K2)
  // die Blätterleiste ausgeblendet hat.
  function inTheWay(sel) {
    var a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
    return !!sel.closest('app-courseview[data-mpo-addons-ks="on"]');
  }

  function setRows(sel, rows) {
    var lab = sel.querySelector('.p-select-label');
    if (!lab || label(sel) === rows || !document.documentElement.contains(sel)) return;
    if (inTheWay(sel)) { setTimeout(function () { setRows(sel, rows); }, 500); return; }

    var root = document.documentElement;
    var focused = document.activeElement;
    var scroll = scrollKeeper(sel);
    var tries = 0;
    function expanded() { return lab.getAttribute('aria-expanded') === 'true'; }
    function finish(ok) {
      setTimeout(function () { // Ausblend-Animation abwarten, dann Fokus zurückgeben
        scroll.release();
        root.classList.remove(BUSY);
        if (document.activeElement === lab) {
          if (focused && focused !== document.body && focused.focus && root.contains(focused)) focused.focus({ preventScroll: true });
          else lab.blur();
        }
      }, ANIMATION_MS);
      if (!ok) MPO.warn('Zeilen pro Seite: Eintrag ' + rows + ' nicht gefunden, Portal-Standard bleibt');
    }
    function pick() {
      var hit = null;
      Array.prototype.forEach.call(options(sel, lab), function (o) { if (o.textContent.trim() === rows) hit = o; });
      scroll.hold(); // nach dem Umstellen holt das Portal den Tabellenanfang ins Bild: Seite soll stehen bleiben
      if (hit) hit.click();
      else if (expanded()) sel.click(); // der Wert fehlt: wieder zuklappen
      finish(!!hit);
    }
    function waitOpen() {
      if (options(sel, lab).length) { setTimeout(pick, ANIMATION_MS); return; }
      if (++tries > 60) { pick(); return; }
      setTimeout(waitOpen, 25);
    }
    root.classList.add(BUSY);
    lab.focus({ preventScroll: true });
    if (!expanded()) sel.click();
    waitOpen();
  }

  MPO.settings.get('courses_rows').then(function (rows) {
    rows = String(rows || '0');
    if (!/^[1-9]\d*$/.test(rows)) return;
    MPO.observe('app-courseview p-paginator p-select', function (sel) {
      if (PATH_RE.test(location.pathname)) whenUsable(sel, function () { setRows(sel, rows); });
    });
  });
})();
