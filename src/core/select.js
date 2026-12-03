// Kern: eine PrimeNG-Auswahl (p-select) des Portals unsichtbar bedienen, wie man es von Hand täte: aufklappen,
// nach der Einblend-Animation einen Eintrag anklicken oder nur die Einträge lesen, wieder zuklappen.
//
// MPO.selectOption(sel, choose, opts) -> true, wenn gestartet; false, wenn die Auswahl gerade belegt ist (von Hand
//   aufgeklappt oder ein anderer Lauf).
//   choose(options) läuft nach der Animation mit den Einträgen ([role="option"]). Gibt es einen davon zurück, wird
//   er angeklickt; sonst klappt die Auswahl wieder zu.
//   opts.onPick()    läuft unmittelbar vor dem Klick auf den Eintrag (K3: Scroll-Position festhalten).
//   opts.done(hit)   läuft am Ende, wenn die Liste weg und die Auswahl wieder sichtbar ist; hit = angeklickter
//                    Eintrag oder null.
//
// Am Live-System ausgemessen (PrimeNG mit p-motion, K3 2026-11-30, E1 2026-12-03), darum der Ablauf:
// - Beim Aufklappen setzt PrimeNG den Fokus in die Auswahl, der Browser scrollt dabei zu ihr hin. Liegt der Fokus
//   schon dort (vorher selbst gesetzt, mit preventScroll), bleibt die Seite stehen. Am Ende geht er zurück.
// - Die Einträge hängen nicht verlässlich unterhalb von p-select (im RPT nicht, in MPO schon); die Liste ist über
//   aria-controls am Label zu finden.
// - Ein Klick auf einen Eintrag während der Einblend-Animation (300 ms) stellt zwar um, lässt die Auswahl aber im
//   Zustand „aufgeklappt“ zurück. Darum erst nach der Animation klicken.
// - Nach einem Eintrag meldet MPO noch kurz aria-expanded="true": Ein Klick zum Zuklappen würde die Liste dann
//   wieder öffnen. Darum nach einem Eintrag nicht mehr klicken.
// - Lädt das Portal nach dem Eintrag Daten nach, blendet es die Liste erst danach aus (E1: über 1 s). Die Liste
//   bleibt so lange unsichtbar (Klasse an <html>, Regel in css/base.css), höchstens RELEASE_MAX.
MPO.selectOption = (function () {
  var BUSY = 'mpo-addons-select-busy';
  var ANIMATION_MS = 400; // Animation des Portals (300 ms) plus Reserve
  var RELEASE_MAX = 5000;

  function labelOf(sel) { return sel.querySelector('.p-select-label'); }
  function optionsOf(sel, lab) {
    var id = lab.getAttribute('aria-controls');
    var list = id ? document.getElementById(id) : null;
    var found = list ? list.querySelectorAll('[role="option"]') : [];
    return found.length ? found : sel.querySelectorAll('[role="option"]');
  }

  return function selectOption(sel, choose, opts) {
    opts = opts || {};
    var lab = labelOf(sel), root = document.documentElement;
    if (!lab || root.classList.contains(BUSY) || lab.getAttribute('aria-expanded') === 'true') return false;
    var focused = document.activeElement, tries = 0, overlay = null;
    function expanded() { return lab.getAttribute('aria-expanded') === 'true'; }
    function gone() { return !(overlay && root.contains(overlay)) && !optionsOf(sel, lab).length; }

    function finish(hit) {
      if (!hit && expanded()) sel.click();
      var waited = 0;
      setTimeout(function release() { // erst die Ausblend-Animation, dann warten, bis die Liste weg ist
        if (!gone() && (waited += 50) < RELEASE_MAX) { setTimeout(release, 50); return; }
        root.classList.remove(BUSY);
        if (document.activeElement === lab) {
          if (focused && focused !== document.body && focused.focus && root.contains(focused)) focused.focus({ preventScroll: true });
          else lab.blur();
        }
        if (opts.done) {
          try { opts.done(hit); } catch (err) { MPO.error('selectOption()', err); }
        }
      }, ANIMATION_MS);
    }
    function pick() {
      var hit = null;
      try { hit = choose(optionsOf(sel, lab)) || null; } catch (err) { MPO.error('selectOption()', err); }
      if (hit) {
        if (opts.onPick) opts.onPick();
        hit.click();
      }
      finish(hit);
    }
    function waitOpen() {
      var found = optionsOf(sel, lab);
      if (found.length) {
        overlay = found[0].closest('.p-select-overlay') || found[0].parentNode;
        setTimeout(pick, ANIMATION_MS);
        return;
      }
      if (++tries > 60) { finish(null); return; }
      setTimeout(waitOpen, 25);
    }

    root.classList.add(BUSY);
    lab.focus({ preventScroll: true });
    sel.click();
    waitOpen();
    return true;
  };
})();
