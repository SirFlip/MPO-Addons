// Modul D1: Statistik in „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO): Personalpositionen ohne Dienste ausblenden.
// Der Bereich „Statistik“ zeigt neben dem festen Raster „Dienst“ die Tabelle „Personalposition“ mit einer Zeile
// je Personalposition. Schränkt ein Filter die Dienste im Browser ein, lässt das Portal die Zeilen stehen, für die
// kein Dienst mehr übrig ist (Stunden 0,00, Anzahl 0, Anteil 0,00). Das Modul blendet sie per Klasse aus (base.css)
// und zeigt sie wieder, sobald ihre Anzahl größer als 0 ist. Nur Anzeige: keine Abfrage, nichts wird entfernt.
// Einstellung duties_stats_hide_empty in core/fields.js.
//
// Am Live-System angesehen (2026-12-03; MA-Dienste nur im Template des RPT, siehe FUNKTIONEN.md), darum so gebaut:
// - Keine PrimeNG-Tabelle, sondern Zeilen aus div.flex mit je einer Zelle pro Spalte. Die Kopfzeile trägt die
//   Klasse „bottomborder“, ihre erste Zelle heißt „Personalposition“ (Meine Dienste bei Fenstern bis 990 px
//   Breite: „Personalpos.“), die Zeile „Gesamt“ trägt „topborder“. Die Zellen sind je nach Ansicht verschieden
//   breit; welche die Anzahl enthält, sagt darum die Kopfzeile.
// - Das Raster „Dienst“ ist genauso gebaut und unterscheidet sich nur durch die Überschrift der ersten Spalte.
// - Bei jeder Filteränderung ersetzt Angular die Zeilen durch neue Elemente; Kopfzeile und „Gesamt“ bleiben
//   stehen, dort ändert sich nur der Text.
// - Zugeklappt („Statistik einblenden“) steht der Inhalt des Bereichs trotzdem im DOM, nur unsichtbar.
// - Die Zeilen mit Nullen zeigen MA-Dienste und Meine Dienste bei Fenstern bis 990 px Breite. In der breiten
//   Ansicht lässt Meine Dienste solche Zeilen schon selbst leer (Zeile ohne Zellen): die bleiben unberührt.
(function () {
  var PATH_RE = /^\/(rpt\/workingtime\/employeeshifts|mpo\/rpt\/mpoemployeeshifts)(\/|$)/i;
  var HIDE = 'mpo-addons-ds-hide';
  var HEAD_RE = /^Personalpos/; // „Personalposition“ und „Personalpos.“

  function text(e) { return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }

  // Anzahl im Zahlenformat des Portals (de-AT, Tausendertrennzeichen möglich): „0“ ist null, „1.024“ nicht.
  function isZero(s) { return /^-?0+(,0+)?$/.test(s.replace(/[\s.'’]/g, '')); }

  function countColumn(header) {
    for (var i = 0; i < header.children.length; i++) if (text(header.children[i]) === 'Anzahl') return i;
    return -1;
  }

  function update(table, header) {
    var col = countColumn(header);
    if (col < 0) return;
    Array.prototype.forEach.call(table.children, function (row) {
      if (row === header) return;
      var cells = row.children;
      var hide = cells.length > col && !row.classList.contains('topborder') && text(cells[0]) !== 'Gesamt' && isZero(text(cells[col]));
      if (row.classList.contains(HIDE) !== hide) row.classList.toggle(HIDE, hide);
    });
  }

  MPO.settings.get('duties_stats_hide_empty').then(function (on) {
    if (!on) return;
    var stop = null;
    var watchers = [];

    // Je Tabelle „Personalposition“ ein eigener Beobachter: Angular ersetzt bei Filteränderungen die Zeilen
    // (childList) oder nur deren Text (characterData). Die Klasse selbst löst nichts aus (keine Attribute beobachtet).
    function watch(header) {
      var table = header.parentElement;
      if (!table || !HEAD_RE.test(text(header.children[0]))) return;
      unwatch(false);
      update(table, header);
      var mo = new MutationObserver(function () { update(table, header); });
      mo.observe(table, { childList: true, subtree: true, characterData: true });
      watchers.push({ mo: mo, table: table });
    }
    // Beobachter beenden: alle, oder nur die von Tabellen, die das Portal inzwischen verworfen hat.
    function unwatch(all) {
      watchers = watchers.filter(function (w) {
        if (!all && document.documentElement.contains(w.table)) return true;
        w.mo.disconnect();
        return false;
      });
    }

    MPO.route(function () {
      if (PATH_RE.test(location.pathname)) {
        // Der Bereich „Statistik“ kommt erst mit den Diensten ins DOM (in MA-Dienste erst nach der Wahl einer
        // Mitarbeiter*in): observe() meldet jede neue Kopfzeile, auch nach erneutem Rendern.
        if (!stop) stop = MPO.observe('.bottomborder', watch);
      } else if (stop) {
        stop(); stop = null;
        unwatch(true);
      }
    });
  });
})();
