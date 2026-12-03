// Funktionen K1 und K4: Links vom MPO-Kurs ins NIU. Die Kursnummer ist in MPO und NIU dieselbe, Ziel ist
// <NIU>/Kripo/Kufer/CourseDetail.aspx?CourseID=<Kursnummer>. Einstellungen niu_link, niu_list_link und niu_base
// sind in core/fields.js definiert.
// K1: Auf /mpo/training/coursedetails?id=<Kursnummer> steht neben dem Feld „Nummer“ ein Button „Im NIU öffnen“.
// K4: In der Kursliste („Kurse suchen“, „Meine Kurse“) steht hinter jeder Kursnummer ein kleines Symbol mit demselben
//     Ziel, in den Zeilen des Portals wie in denen der Live-Suche (K2, gleicher Aufbau td > span.responsiveContent > a).
//     Live gesehen am 2026-12-03: dieser Aufbau mit .p-column-title „Nr“ in beiden Listen; beim Blättern und beim
//     Tab-Wechsel bleibt je Kursnummer genau ein Symbol mit passendem Ziel; Anrechnungskurse haben Kursnummern mit „A“.
(function () {
  var BTN_ID = 'mpo-addons-niu-course-link';
  var LIST_CLASS = 'mpo-addons-niu-list-link';
  var PATH_RE = /^\/mpo\/training\/coursedetails/i;
  var LIST_RE = /^\/mpo\/training\/(courses|mycourses)\/?$/i;

  function courseId(nummerValue) {
    var fromUrl = new URLSearchParams(location.search).get('id');
    if (fromUrl && /^\d+$/.test(fromUrl)) return fromUrl;
    var v = (nummerValue || '').trim();
    return /^\d+$/.test(v) ? v : null;
  }

  function remove() {
    var b = document.getElementById(BTN_ID);
    if (b) b.parentNode.removeChild(b);
  }

  MPO.settings.getAll().then(function (s) {
    var base = s.niu_base || 'https://niu.wrk.at';
    function niuUrl(id) { return base + '/Kripo/Kufer/CourseDetail.aspx?CourseID=' + id; }
    function niuTitle(id) { return 'Kurs ' + id + ' im NIU öffnen'; }

    function insert(strong) {
      if (strong.textContent.trim() !== 'Nummer' || !PATH_RE.test(location.pathname)) return;
      var label = strong.closest('label');
      var valueCell = label && label.nextElementSibling;
      if (!valueCell) return;
      var id = courseId(valueCell.textContent);
      if (!id) return;
      var href = niuUrl(id);
      var existing = document.getElementById(BTN_ID);
      if (existing && existing.parentNode === valueCell) { existing.href = href; return; }
      remove();
      valueCell.appendChild(MPO.el('a', {
        id: BTN_ID, href: href, target: '_blank', rel: 'noopener',
        class: 'p-button p-component p-button-sm', title: niuTitle(id)
      }, [
        MPO.el('span', { class: 'p-button-icon p-button-icon-left pi pi-external-link' }),
        MPO.el('span', { class: 'p-button-label', text: 'Im NIU öffnen' })
      ]));
    }

    // K4: Symbol hinter der Kursnummer. Angular kann beim Blättern die Zeile behalten und nur den Text der Kursnummer
    // tauschen: Darum zieht ein Beobachter je Kursnummer das Ziel nach. Ersetzt Angular nur den Link und behält die
    // Zelle, gehört ein vorhandenes Symbol zum alten Link und muss weg.
    function listLink(nrLink) {
      var cell = nrLink.parentNode;
      var title = cell.parentNode && cell.parentNode.querySelector('.p-column-title');
      if (!title || title.textContent.trim() !== 'Nr' || !LIST_RE.test(location.pathname)) return;
      Array.prototype.forEach.call(cell.querySelectorAll('.' + LIST_CLASS), function (old) { cell.removeChild(old); });
      var icon = null;
      function sync() {
        var id = nrLink.textContent.trim();
        if (!/^\d+$/.test(id)) { if (icon && icon.parentNode) icon.parentNode.removeChild(icon); return; }
        if (!icon) {
          icon = MPO.el('a', {
            class: LIST_CLASS + ' p-button p-component p-button-sm p-button-icon-only', target: '_blank', rel: 'noopener',
            // ein Klick soll nur den neuen Tab öffnen, nichts in der Zeile des Portals auslösen
            onclick: function (ev) { ev.stopPropagation(); }
          }, [MPO.el('span', { class: 'p-button-icon pi pi-external-link' })]);
        }
        icon.href = niuUrl(id);
        icon.title = niuTitle(id);
        icon.setAttribute('aria-label', icon.title);
        if (icon.parentNode !== cell || icon.previousSibling !== nrLink) cell.insertBefore(icon, nrLink.nextSibling);
      }
      sync();
      new MutationObserver(sync).observe(nrLink, { childList: true, characterData: true, subtree: true });
    }

    if (s.niu_list_link) MPO.observe('app-courseview td > span.responsiveContent > a:not(.' + LIST_CLASS + ')', listLink);

    if (!s.niu_link) return;
    var stop = null;
    MPO.route(function () {
      if (PATH_RE.test(location.pathname)) {
        // Angular rendert die Felder nach; observe() greift jedes neue „Nummer“-Label ab
        if (!stop) stop = MPO.observe('.field label strong', insert);
      } else {
        if (stop) { stop(); stop = null; }
        remove();
      }
    });
  });
})();
