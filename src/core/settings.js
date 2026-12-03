// Einstellungen: Die Felder stehen zentral in core/fields.js (MPO.settings.define), der
// Einstellungsdialog wird daraus als Overlay auf jeder Portal-Seite gerendert.
// Öffnen: Tampermonkey-Menü, Abzeichen unten rechts oder <Portal>/login/#mpo-addons-settings.
MPO.settings = (function () {
  var fields = [];
  var byKey = {};
  var ID = 'mpo-addons-settings';
  var cssDone = false;

  var CSS = [
    '#' + ID + '{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:4vh 1em;font:14px/1.4 "Segoe UI",Roboto,Arial,sans-serif;color:#222}',
    '#' + ID + ' .mpo-box{background:#fff;border-top:4px solid #bb0000;max-width:640px;width:100%;padding:1.5em 2em;box-shadow:0 4px 24px rgba(0,0,0,.35);border-radius:0 0 6px 6px}',
    '#' + ID + ' h2{margin:0 0 .5em;font-size:1.4em}',
    '#' + ID + ' h4{margin:1.4em 0 .4em;font-size:1em;border-bottom:1px solid #ddd;padding-bottom:.2em}',
    '#' + ID + ' label.mpo-row{display:block;margin:.35em 0;cursor:pointer}',
    '#' + ID + ' label.mpo-row input[type=checkbox]{margin-right:.5em;vertical-align:middle}',
    '#' + ID + ' label.mpo-row select,#' + ID + ' label.mpo-row input[type=text],#' + ID + ' label.mpo-row input[type=number]{display:block;margin:.2em 0 .1em;padding:.3em;min-width:12em;max-width:100%}',
    '#' + ID + ' .mpo-hint{color:#666;font-size:.9em;margin:.1em 0 0 0}',
    '#' + ID + ' .mpo-actions{margin-top:2em;display:flex;align-items:center;gap:1em;flex-wrap:wrap}',
    '#' + ID + ' button{padding:.5em 1.4em;border:0;cursor:pointer;font-size:14px;border-radius:3px}',
    '#' + ID + ' button.mpo-save{background:#bb0000;color:#fff}',
    '#' + ID + ' button.mpo-close{background:#eee;color:#222}',
    '#' + ID + ' .mpo-status{color:#2a7a2a}',
    '#' + ID + ' .mpo-foot{margin-top:2em;font-size:11px;color:#777}'
  ].join('\n');

  // define({ key, type: 'checkbox'|'select'|'text'|'number', def, group, label, hint, options: [{value,text}] })
  function define(f) {
    if (!f || !f.key) throw new Error('settings.define: key fehlt');
    if (byKey[f.key]) return byKey[f.key];
    f = Object.assign({ type: 'checkbox', group: 'Allgemein', label: f.key }, f);
    fields.push(f);
    byKey[f.key] = f;
    return f;
  }

  function get(key) {
    var f = byKey[key];
    return MPO.store.get(key, f ? f.def : undefined);
  }

  function set(key, value) { return MPO.store.set(key, value); }

  function getAll() {
    return Promise.all(fields.map(function (f) { return get(f.key); })).then(function (vals) {
      var out = {};
      fields.forEach(function (f, i) { out[f.key] = vals[i]; });
      return out;
    });
  }

  function close() {
    var o = document.getElementById(ID);
    if (o) o.parentNode.removeChild(o);
    if (location.hash === '#' + ID) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    }
  }

  function open() {
    if (document.getElementById(ID)) return;
    if (!cssDone) { MPO.addStyle(CSS); cssDone = true; }
    var el = MPO.el;

    var inputs = {};
    var box = el('div', { class: 'mpo-box', role: 'dialog', 'aria-label': 'MPO-Addons Einstellungen' }, [
      el('h2', { text: 'MPO-Addons – Einstellungen' })
    ]);

    var groups = [];
    fields.forEach(function (f) { if (groups.indexOf(f.group) < 0) groups.push(f.group); });
    if (!fields.length) box.appendChild(el('p', { text: 'Keine Einstellungen vorhanden.' }));
    groups.forEach(function (g) {
      box.appendChild(el('h4', { text: g }));
      fields.filter(function (f) { return f.group === g; }).forEach(function (f) {
        var input;
        if (f.type === 'select') {
          input = el('select', {}, (f.options || []).map(function (o) { return el('option', { value: o.value, text: o.text }); }));
        } else {
          input = el('input', { type: f.type });
        }
        input.dataset.key = f.key;
        inputs[f.key] = input;
        var row = el('label', { class: 'mpo-row' });
        if (f.type === 'checkbox') { row.appendChild(input); row.appendChild(document.createTextNode(f.label)); }
        else { row.appendChild(document.createTextNode(f.label)); row.appendChild(input); }
        if (f.hint) row.appendChild(el('div', { class: 'mpo-hint', text: f.hint }));
        box.appendChild(row);
      });
    });

    var status = el('span', { class: 'mpo-status' });
    var save = el('button', { class: 'mpo-save', text: 'Speichern', onclick: function () {
      var all = fields.map(function (f) {
        var i = inputs[f.key], v;
        if (f.type === 'checkbox') v = i.checked;
        else if (f.type === 'number') v = i.value === '' ? f.def : Number(i.value);
        else v = i.value.trim();
        return set(f.key, v);
      });
      Promise.all(all).then(function () {
        status.textContent = 'Gespeichert. Offene Portal-Seiten neu laden.';
        setTimeout(function () { status.textContent = ''; }, 3000);
      });
    } });
    var closeBtn = el('button', { class: 'mpo-close', text: 'Schließen', onclick: close });
    box.appendChild(el('div', { class: 'mpo-actions' }, [save, closeBtn, status]));
    box.appendChild(el('p', { class: 'mpo-foot', text: 'MPO-Addons ' + MPO.version + ' · Speicher: ' + MPO.store.backend +
      ' · Einstellungen gelten für alle Seiten unter ' + MPO.base.replace(/^https?:\/\//, '') + '.' }));

    var overlay = el('div', { id: ID, onclick: function (ev) { if (ev.target === overlay) close(); } }, [box]);
    document.body.appendChild(overlay);

    getAll().then(function (vals) {
      fields.forEach(function (f) {
        var i = inputs[f.key];
        if (f.type === 'checkbox') i.checked = !!vals[f.key];
        else i.value = vals[f.key] === undefined || vals[f.key] === null ? '' : String(vals[f.key]);
      });
    });
  }

  return { define: define, get: get, set: set, getAll: getAll, open: open, close: close,
    fields: function () { return fields.slice(); }, id: ID };
})();
