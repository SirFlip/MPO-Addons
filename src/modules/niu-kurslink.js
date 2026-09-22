// Modul K1: Link vom MPO-Kurs ins NIU.
// Auf /mpo/training/coursedetails?id=<Kursnummer> wird neben dem Feld „Nummer“ ein Button
// „Im NIU öffnen“ eingefügt, der https://niu.wrk.at/Kripo/Kufer/CourseDetail.aspx?CourseID=<Kursnummer> öffnet.
// Die Kursnummer ist in MPO und NIU dieselbe. Einstellungen niu_link und niu_base sind in core/fields.js definiert.
(function () {
  var BTN_ID = 'mpo-addons-niu-course-link';
  var PATH_RE = /^\/mpo\/training\/coursedetails/i;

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
    if (!s.niu_link) return;
    var base = s.niu_base || 'https://niu.wrk.at';

    function insert(strong) {
      if (strong.textContent.trim() !== 'Nummer' || !PATH_RE.test(location.pathname)) return;
      var label = strong.closest('label');
      var valueCell = label && label.nextElementSibling;
      if (!valueCell) return;
      var id = courseId(valueCell.textContent);
      if (!id) return;
      var href = base + '/Kripo/Kufer/CourseDetail.aspx?CourseID=' + id;
      var existing = document.getElementById(BTN_ID);
      if (existing && existing.parentNode === valueCell) { existing.href = href; return; }
      remove();
      valueCell.appendChild(MPO.el('a', {
        id: BTN_ID, href: href, target: '_blank', rel: 'noopener',
        class: 'p-button p-component p-button-sm', title: 'Kurs ' + id + ' im NIU öffnen'
      }, [
        MPO.el('span', { class: 'p-button-icon p-button-icon-left pi pi-external-link' }),
        MPO.el('span', { class: 'p-button-label', text: 'Im NIU öffnen' })
      ]));
    }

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
