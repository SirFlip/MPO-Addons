// Modul K3: Zeilen pro Seite in der Kursliste („Kurse suchen“, „Meine Kurse“).
// Das Portal beginnt immer mit 10 Zeilen und bietet 10, 20, 50, 100 an. Das Modul wählt beim Erscheinen der
// Tabelle den eingestellten Wert in der Auswahl der Blätterleiste (p-paginator p-select) über MPO.selectOption
// (core/select.js), so wie man es von Hand täte. Je Tabelle einmal; wer danach selbst umstellt, behält seinen Wert.
// Einstellung courses_rows in core/fields.js ("0" = Portal-Standard, nichts tun).
//
// Am Live-System (2026-11-30) ausgemessen, was nur K3 betrifft:
// - Bei leerer Tabelle ist die Auswahl deaktiviert (Klasse p-disabled) und nimmt keinen Klick an.
// - Nach dem Umstellen scrollt das Portal zum Tabellenanfang; beim Laden der Seite soll sie aber oben bleiben.
(function () {
  var PATH_RE = /^\/mpo\/training\/(courses|mycourses)\/?$/i;
  function label(sel) {
    var l = sel.querySelector('.p-select-label');
    return l ? l.textContent.trim() : '';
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
    if (label(sel) === rows || !document.documentElement.contains(sel)) return;
    function retry() { setTimeout(function () { setRows(sel, rows); }, 500); }
    if (inTheWay(sel)) { retry(); return; }

    var scroll = scrollKeeper(sel);
    var started = MPO.selectOption(sel, function (options) {
      var hit = null;
      Array.prototype.forEach.call(options, function (o) { if (o.textContent.trim() === rows) hit = o; });
      return hit;
    }, {
      onPick: scroll.hold, // nach dem Umstellen holt das Portal den Tabellenanfang ins Bild: Seite soll stehen bleiben
      done: function (hit) {
        scroll.release();
        if (!hit) MPO.warn('Zeilen pro Seite: Eintrag ' + rows + ' nicht gefunden, Portal-Standard bleibt');
      }
    });
    if (!started) retry(); // jemand hat die Auswahl gerade selbst offen
  }

  MPO.settings.get('courses_rows').then(function (rows) {
    rows = String(rows || '0');
    if (!/^[1-9]\d*$/.test(rows)) return;
    MPO.observe('app-courseview p-paginator p-select', function (sel) {
      if (PATH_RE.test(location.pathname)) whenUsable(sel, function () { setRows(sel, rows); });
    });
  });
})();
