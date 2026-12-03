// Verhaltenstests A1: Sitzungsdauer anheben (modules/session.js).
// Läuft über behaviour.js (allein: node behaviour.js a1); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, code, t } = h;
  let w;

  // ---- Modul A1: Sitzung -----------------------------------------------------
  // fetch-Attrappe für die Session-API: zeichnet Aufrufe auf
  function sessionFetch(current) {
    const calls = [];
    const f = async (url, init) => {
      calls.push({ url, method: (init && init.method) || 'GET', body: init && init.body });
      if (/\/login\/api\/session$/.test(url)) {
        if (calls[calls.length - 1].method === 'PATCH') { current = JSON.parse(init.body).maxInactiveInterval; return okJson({ maxInactiveInterval: current }); }
        return okJson({ id: 'x', creationTime: 1, maxInactiveInterval: current });
      }
      return { ok: false, status: 404, headers: { get: () => '' } };
    };
    f.calls = calls;
    return f;
  }

  delete store['session_last_check']; store['session_target'] = '"43200"';
  let sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/login/', pages.landing(), sf);
  await wait(80);
  t('session: GET dann PATCH auf Zielwert', sf.calls.length === 2 && sf.calls[0].method === 'GET' && sf.calls[1].method === 'PATCH' && sf.calls[1].body === '{"maxInactiveInterval":43200}');
  t('session: Auswahl auf der Login-Seite nachgezogen', w.document.getElementById('maxInactiveInterval').value === '43200');
  t('session: Zeitstempel gespeichert', typeof JSON.parse(store['session_last_check']) === 'number');
  sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf);
  await wait(80);
  t('session: innerhalb von 5 Minuten keine zweite Prüfung', sf.calls.length === 0);
  delete store['session_last_check'];
  sf = sessionFetch(43200);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf);
  await wait(80);
  t('session: bereits lang genug, kein PATCH', sf.calls.length === 1 && sf.calls[0].method === 'GET');
  delete store['session_last_check']; store['session_target'] = '"3600"';
  sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf);
  await wait(80);
  t('session: nur anheben, nie senken', sf.calls.length === 1);
  // Prüfung schlägt fehl: die nächste Portal-Seite prüft wieder, nicht erst nach 5 Minuten
  delete store['session_last_check']; store['session_target'] = '"43200"';
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), async () => ({ ok: false, status: 503, headers: { get: () => '' } }));
  await wait(80);
  sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf);
  await wait(80);
  t('session: nach HTTP-Fehler prüft die nächste Portal-Seite erneut', sf.calls.length === 2);
  delete store['session_last_check'];
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), async () => okJson({ unerwartet: true }));
  await wait(80);
  sf = sessionFetch(21600);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf);
  await wait(80);
  t('session: nach unerwarteter Antwort prüft die nächste Portal-Seite erneut', sf.calls.length === 2);
  delete store['session_last_check']; store['session_extend'] = 'false';
  sf = sessionFetch(1800);
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), sf);
  await wait(80);
  t('session: abgeschaltet, kein Aufruf', sf.calls.length === 0);
  delete store['session_extend']; delete store['session_target'];
};
