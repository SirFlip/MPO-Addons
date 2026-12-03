// Modul D3: „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO) scrollen als ganze Seite.
// Das Portal zwängt die Liste in die Fensterhöhe: Die Tabelle ist ein PrimeNG-p-table mit scrollHeight „flex“, ihr
// Kopf (Zeitraum und die Bereiche „Filter für Personalposition“, „Statistik“, „Kolleg*innen“) nimmt sich den Platz
// zuerst, die Zeilen bekommen den Rest und rollen darin. Sind die Bereiche aufgeklappt, bleibt für die Zeilen nichts
// übrig; im RPT schneidet „layout-content“ (overflow: hidden) zudem alles ab, was über das Fenster hinausragt.
// Das Modul setzt nur ein Attribut am html-Element; die Regeln in css/base.css lassen die Tabelle so lang werden wie
// ihre Zeilen, und die ganze Seite scrollt. Der Tabellenkopf des Portals ist sticky und bleibt dann oben am Fenster
// stehen. Nur Anzeige: keine Abfrage, nichts am DOM des Portals geändert. Einstellung duties_page_scroll in
// core/fields.js.
(function () {
  var PATH_RE = /^\/(rpt\/workingtime\/employeeshifts|mpo\/rpt\/mpoemployeeshifts)(\/|$)/i;
  var ATTR = 'data-mpo-addons-dsc';

  MPO.settings.get('duties_page_scroll').then(function (on) {
    if (!on) return;
    MPO.route(function () {
      var root = document.documentElement;
      if (PATH_RE.test(location.pathname)) root.setAttribute(ATTR, '');
      else root.removeAttribute(ATTR);
    });
  });
})();
