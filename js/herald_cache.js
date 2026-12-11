/* ============================================================
   Heraldo · caché de cartas y avisos de red (un solo sitio)

   Lo comparten el editor de colecciones (`cap_coll.js`), el
   generador (`cap_gen.js`) y el desafío del día (`herald_daily.js`).
   Antes cada archivo tenía su copia de estas cinco funciones.

   Las cartas salen primero de `effectcraft/cache/<set>.json`, la
   caché local: carga sin conexión y sin esperas. Scryfall solo se
   pide si falta esa caché. Un fallo de red se cuenta en el idioma
   del jugador, nunca con el texto inglés del navegador.
   ============================================================ */
(function () {
  'use strict';

  var CACHE = 'effectcraft/cache/';

  /* Texto de error para el jugador. `offline` es la frase ya traducida
     («sin conexión con Scryfall…»). */
  function netMsg(e, offline) {
    var m = String((e && e.message) || e || '');
    if (!m || /fetch|network|load failed/i.test(m)) return offline || m;
    return m;
  }

  /* JSON de Scryfall (en inglés) → cartas del motor. Fuera tokens,
     emblemas, arte y tierras básicas: no son cartas de sobre. */
  function cardsFromCache(raw) {
    var out = [], seen = {};
    (raw || []).forEach(function (x) {
      if (!x || x.object !== 'card' || !x.name || !x.type_line) return;
      if (x.layout === 'token' || x.layout === 'double_faced_token' ||
        x.layout === 'art_series' || x.layout === 'emblem') return;
      if (/Token|Emblem|Basic Land/i.test(x.type_line)) return;
      if (typeof normCard !== 'function') return;
      var c = normCard(x);
      if (!c || !c.name || seen[c.name]) return;
      seen[c.name] = 1; out.push(c);
    });
    return out;
  }

  /* Cartas del set desde la caché local. `null` si no está o no vale. */
  function cachedPool(code) {
    if (typeof normCard !== 'function') return Promise.resolve(null);
    return fetch(CACHE + String(code).toLowerCase() + '.json', { cache: 'force-cache' })
      .then(function (r) { if (!r.ok) throw new Error('no está la caché'); return r.json(); })
      .then(function (raw) { var out = cardsFromCache(raw); return out.length ? out : null; })
      .catch(function () { return null; });
  }

  /* ¿Hay conexión? Una petición corta lo dice; así el aviso distingue
     «sin red» de «Scryfall no dio cartas». */
  function online() {
    return new Promise(function (res) {
      var ctl = null, t = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) {} res(false); }, 6000);
      try { ctl = new AbortController(); } catch (e) {}
      fetch('https://api.scryfall.com/cards/named?exact=Plains', ctl ? { signal: ctl.signal } : undefined)
        .then(function () { clearTimeout(t); res(true); }, function () { clearTimeout(t); res(false); });
    });
  }

  /* Set completo: caché primero; si falta, Scryfall.
     `msg` = { offline, empty, load } ya traducidos. */
  function loadSetCards(code, msg) {
    msg = msg || {};
    var offline = msg.offline || 'sin conexión.';
    return cachedPool(code).then(function (cached) {
      if (cached) return cached;
      if (typeof searchCards !== 'function') throw new Error(msg.load || offline);
      return online().then(function (ok) {
        if (!ok) throw new Error(offline);
        return searchCards('game:paper set:' + code, 3);
      }).then(function (list) {
        if (!list || !list.length) {
          return online().then(function (ok) { throw new Error(ok ? (msg.empty || offline) : offline); });
        }
        return list;
      }, function (e) { throw new Error(netMsg(e, offline)); });
    });
  }

  window.HeraldCache = {
    CACHE: CACHE,
    netMsg: netMsg,
    cardsFromCache: cardsFromCache,
    cachedPool: cachedPool,
    online: online,
    loadSetCards: loadSetCards
  };
})();
