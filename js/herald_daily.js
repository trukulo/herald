/* ============================================================
   Desafío del día
   Una colección de 100 cartas y un mazo rival iguales para todos,
   sacados de una semilla con la fecha. La racha y los resultados
   se guardan en localStorage. El código (HRLD-…) reabre el día.
   ============================================================ */
(function () {
  'use strict';

  var SETS = ['BRO', 'DMU', 'DOM', 'DSK', 'ECL', 'ELD', 'FDN', 'GRN', 'IKO', 'NEO', 'ONE', 'RNA', 'SNC', 'THB', 'WAR', 'WOE'];
  var LS = 'herald_daily_v1';
  var COLORS = 'WUBRG';
  var BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  var NAME = { es: { W: 'blanco', U: 'azul', B: 'negro', R: 'rojo', G: 'verde' },
    en: { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' },
    fr: { W: 'blanc', U: 'bleu', B: 'noir', R: 'rouge', G: 'vert' } };

  /* textos del panel en el idioma de la web */
  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
  if (!NAME[LG]) LG = 'es';
  var TX = {
    es: { best: 'mejor {n}', won: 'Hoy: ganado.', lost: 'Hoy: perdido.', idle: 'Hoy: sin jugar.',
      won1: 'ganado', lost1: 'perdido', idle1: 'sin jugar',
      meta: 'Hoy {d} · {s} · código {c}', collection: 'colección de {n} cartas',
      you: 'tú', rival: 'rival', today: 'hoy {d}',
      copied: 'Código copiado.', copyManual: 'Copia el código a mano: {c}',
      preparing: 'Preparando la colección de {d}…', ready: 'Reparto listo.',
      loadFail: 'No se pudo cargar: {e}', badCode: 'Ese código no vale. Revisa que sea HRLD-…',
      codeOf: 'Código del {d}.', codeTap: 'Código del {d}. Pulsa «Jugar ese día».',
      share: 'Heraldo · Desafío del día {d} · {c}' },
    en: { best: 'best {n}', won: 'Today: won.', lost: 'Today: lost.', idle: 'Today: not played.',
      won1: 'won', lost1: 'lost', idle1: 'not played',
      meta: 'Today {d} · {s} · code {c}', collection: 'collection of {n} cards',
      you: 'you', rival: 'rival', today: 'today {d}',
      copied: 'Code copied.', copyManual: 'Copy the code by hand: {c}',
      preparing: 'Preparing the collection for {d}…', ready: 'Draw ready.',
      loadFail: 'Could not load: {e}', badCode: 'That code is not valid. Check it starts with HRLD-…',
      codeOf: 'Code for {d}.', codeTap: 'Code for {d}. Press “Play that day”.',
      share: 'Herald · Daily challenge {d} · {c}' },
    fr: { best: 'meilleur {n}', won: 'Aujourd’hui : gagné.', lost: 'Aujourd’hui : perdu.', idle: 'Aujourd’hui : pas joué.',
      won1: 'gagné', lost1: 'perdu', idle1: 'pas joué',
      meta: 'Aujourd’hui {d} · {s} · code {c}', collection: 'collection de {n} cartes',
      you: 'vous', rival: 'rival', today: 'aujourd’hui {d}',
      copied: 'Code copié.', copyManual: 'Copiez le code à la main : {c}',
      preparing: 'Préparation de la collection du {d}…', ready: 'Tirage prêt.',
      loadFail: 'Impossible de charger : {e}', badCode: 'Ce code ne vaut pas. Vérifiez qu’il commence par HRLD-…',
      codeOf: 'Code du {d}.', codeTap: 'Code du {d}. Appuyez sur « Jouer ce jour ».',
      share: 'Héraut · Défi du jour {d} · {c}' }
  };
  function tr(k, v) {
    var s = (TX[LG] || TX.es)[k] || (TX.es[k] || k);
    return String(s).replace(/\{(\w+)\}/g, function (m, n) { return (v && v[n] != null) ? String(v[n]) : m; });
  }

  /* ---------- fechas y azar con semilla ---------- */

  function pad(n) { return String(n).length < 2 ? '0' + n : String(n); }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function isDate(s) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(new Date(s + 'T12:00:00').getTime());
  }

  function hash32(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(arr, r) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  /* ---------- código para compartir ---------- */

  function codeFor(date) {
    var ymd = date.slice(2).replace(/-/g, '');
    var sum = hash32('herald-daily|' + date).toString(36).toUpperCase();
    while (sum.length < 4) sum = '0' + sum;
    return 'HRLD-' + ymd + '-' + sum.slice(0, 4);
  }

  function dateFromCode(code) {
    var m = /^HRLD-(\d{2})(\d{2})(\d{2})-([A-Z0-9]{4})$/i.exec(String(code || '').trim());
    if (!m) return null;
    var date = '20' + m[1] + '-' + m[2] + '-' + m[3];
    if (!isDate(date)) return null;
    if (codeFor(date) !== String(code).trim().toUpperCase()) return null;
    return date;
  }

  /* ---------- datos de la colección ---------- */

  var _sets = {};

  var CACHE = 'effectcraft/cache/';

  /* La caché y sus filtros viven en `js/herald_cache.js` (los mismos que usan
     el editor de colecciones y el generador). */
  function cardsFromCache(raw) {
    if (window.HeraldCache) return window.HeraldCache.cardsFromCache(raw);
    throw new Error('faltan los datos de cartas');
  }

  /* Si el archivo de la caché no está (página publicada sin la carpeta, o abierta
     como archivo), el set se pide a Scryfall. Así el desafío y la campaña siguen
     funcionando donde falte `effectcraft/cache`. */
  function loadSet(code) {
    if (_sets[code]) return _sets[code];
    var file = CACHE + String(code).toLowerCase() + '.json';
    _sets[code] = fetch(file, { cache: 'force-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('no está ' + file + ' (' + r.status + ')');
        return r.json();
      })
      .then(function (raw) {
        if (typeof normCard !== 'function') throw new Error('faltan los datos de cartas');
        return cardsFromCache(raw);
      })
      .catch(function (err) {
        if (typeof window.searchCards !== 'function') { delete _sets[code]; throw err; }
        return window.searchCards('game:paper set:' + String(code).toLowerCase(), 3)
          .then(function (list) {
            if (!list || !list.length) throw err;
            return list;
          }, function () { throw err; })
          .catch(function () {
            /* sin caché y sin red: el siguiente intento vuelve a probar */
            delete _sets[code];
            throw new Error('falta ' + file + ' y no hay conexión con Scryfall');
          });
      });
    return _sets[code];
  }

  function setName(code) {
    try {
      var l = window.__HERALD_SETS || [];
      for (var i = 0; i < l.length; i++) if (String(l[i].code).toUpperCase() === code) return l[i].name;
    } catch (e) { }
    return code;
  }

  function ciOk(card, colors) {
    var ci = card.ci || [];
    for (var i = 0; i < ci.length; i++) if (colors.indexOf(ci[i]) < 0) return false;
    return true;
  }

  /* 100 cartas: 20 por color, sin repetir nombre; lo que falte se rellena. */
  function buildPool(cards, r) {
    var used = {}, pool = [];
    var usable = shuffled(cards.filter(function (c) { return !c.land; }), r);
    COLORS.split('').forEach(function (col) {
      var legal = usable.filter(function (c) { return ciOk(c, [col]) && !used[c.name]; });
      legal.slice(0, 20).forEach(function (c) { used[c.name] = 1; pool.push(c); });
    });
    var rest = usable.filter(function (c) { return !used[c.name]; });
    rest.slice(0, Math.max(0, 100 - pool.length)).forEach(function (c) { used[c.name] = 1; pool.push(c); });
    return pool;
  }

  function rank(c, r) {
    var q = c.rarity === 'mythic' ? 3 : c.rarity === 'rare' ? 2 : c.rarity === 'uncommon' ? 1 : 0;
    var body = Math.min(10, (c.pow || 0) + (c.tou || 0));
    var cmc = c.cmc || 0;
    return q * 1.8 + (c.creature ? 1.2 : 0) + body * 0.12 - Math.abs(cmc - 3) * 0.3 + r() * 1.1;
  }

  function buildDeck(pool, pair, seed, name, setCode) {
    var r = rng(seed);
    var legal = pool.filter(function (c) { return !c.land && ciOk(c, pair); });
    legal.forEach(function (c) { c.__r = rank(c, r); });
    legal.sort(function (a, b) { return b.__r - a.__r; });

    var picked = [], creatures = 0, big = 0;
    for (var i = 0; i < legal.length && picked.length < 23; i++) {
      var c = legal[i];
      if (c.creature) {
        if (creatures >= 15) continue;
        if ((c.cmc || 0) >= 6 && big >= 2) continue;
        creatures++; if ((c.cmc || 0) >= 6) big++;
      }
      picked.push(c);
    }
    for (var j = 0; j < legal.length && picked.length < 23; j++) if (picked.indexOf(legal[j]) < 0) picked.push(legal[j]);

    var captain = null, best = -1;
    picked.forEach(function (c) {
      if (!c.creature) return;
      var s = (c.legendary ? 100 : 0) + (c.pow || 0) + (c.tou || 0) - (c.cmc || 0) * 0.2;
      if (s > best) { best = s; captain = c; }
    });
    if (!captain) {
      var extra = legal.filter(function (c) { return c.creature; })[0];
      if (extra && picked.indexOf(extra) < 0) picked[picked.length - 1] = extra;
      captain = extra || picked[0];
    }
    var seenPick = {}, uniq = [];
    picked.forEach(function (c) { if (c && !seenPick[c.name]) { seenPick[c.name] = 1; uniq.push(c); } });
    picked = uniq;

    var pips = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    picked.forEach(function (c) { (c.colors || []).forEach(function (k) { if (pips[k] != null) pips[k]++; }); });
    var a = pair[0], b = pair[1];
    var na = pips[a] + pips[b] ? Math.round(17 * pips[a] / (pips[a] + pips[b])) : 9;
    na = Math.max(6, Math.min(11, na));
    var lands = Math.max(15, 40 - picked.length);
    if (na > lands - 4) na = lands - 4;
    var cards = picked.map(function (c) { return c.name; });
    for (var k = 0; k < na; k++) cards.push(BASIC[a]);
    for (var k2 = 0; k2 < lands - na; k2++) cards.push(BASIC[b]);
    while (cards.length < 40) cards.push(BASIC[a]);

    return {
      id: 'daily-' + setCode + '-' + pair,
      name: name,
      cards: cards,
      captain: captain ? captain.name : null,
      commander: captain ? captain.name : null,
      basicArt: {},
      basicPrints: {},
      basicArtLang: '',
      setCode: setCode,
      daily: true
    };
  }

  var _days = {};

  function dayData(date) {
    if (_days[date]) return Promise.resolve(_days[date]);
    var h = hash32('herald-daily|' + date);
    var setCode = SETS[h % SETS.length];
    var r = rng(h);
    return loadSet(setCode).then(function (cards) {
      var pool = buildPool(cards, r);
      var pairA = shuffled(COLORS.split(''), r).slice(0, 2).sort();
      var rest = COLORS.split('').filter(function (c) { return pairA.indexOf(c) < 0; });
      var pairB = shuffled(rest, r).slice(0, 2).sort();
      var day = {
        date: date,
        code: codeFor(date),
        setCode: setCode,
        setName: setName(setCode),
        pool: pool,
        pairA: pairA,
        pairB: pairB,
        mine: buildDeck(pool, pairA, hash32(date + '|yo'), 'Desafío del día · ' + setName(setCode) + ' · ' + pairA.join(''), setCode),
        opp: buildDeck(pool, pairB, hash32(date + '|rival'), 'Rival del día · ' + setName(setCode) + ' · ' + pairB.join(''), setCode)
      };
      _days[date] = day;
      return day;
    });
  }

  /* ---------- racha guardada ---------- */

  function readStore() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { }
    if (!s || typeof s !== 'object') s = {};
    if (!s.results || typeof s.results !== 'object') s.results = {};
    if (typeof s.best !== 'number') s.best = 0;
    return s;
  }

  function writeStore(s) {
    try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { }
  }

  function shiftDate(date, n) {
    var d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function streakEnding(s, date) {
    var n = 0, d = date, guard = 0;
    while (s.results[d] === 'win' && guard++ < 400) { n++; d = shiftDate(d, -1); }
    return n;
  }

  function displayStreak(s) {
    var t = today();
    var d = s.results[t] === 'win' ? t : shiftDate(t, -1);
    return streakEnding(s, d);
  }

  function record(date, win) {
    if (date > today()) return;
    var s = readStore();
    if (s.results[date]) return;
    s.results[date] = win ? 'win' : 'loss';
    var keys = Object.keys(s.results);
    if (keys.length > 420) keys.sort().slice(0, keys.length - 420).forEach(function (k) { delete s.results[k]; });
    var n = streakEnding(s, date);
    if (n > s.best) s.best = n;
    writeStore(s);
    render();
  }

  /* ---------- juego ---------- */

  var activeGame = null;

  function startDaily(day) {
    window.__dailyNext = day.date;
    try {
      startGame(day.mine, day.opp, 'duel');
    } catch (e) {
      window.__dailyNext = null;
      throw e;
    }
  }

  /* La partida normal limpia la marca del día. */
  if (typeof window.startGame === 'function') {
    var baseStart = window.startGame;
    window.startGame = function () {
      var date = window.__dailyNext || null;
      window.__dailyNext = null;
      activeGame = date ? { date: date } : null;
      return baseStart.apply(this, arguments);
    };
  }

  if (typeof window.endGame === 'function') {
    var baseEnd = window.endGame;
    window.endGame = function (winner) {
      var g = activeGame;
      activeGame = null;
      var r = baseEnd.apply(this, arguments);
      try { if (g && g.date) record(g.date, winner === 'you'); } catch (e) { }
      return r;
    };
  }

  /* ---------- panel ---------- */

  function q(id) { return document.getElementById(id); }

  function setStatus(msg) { var el = q('jdStatus'); if (el) el.textContent = msg || ''; }

  function colorText(pair) {
    var nm = NAME[LG] || NAME.es;
    return pair.map(function (c) { return nm[c] || c; }).join(' + ');
  }

  function render() {
    var t = today();
    var s = readStore();
    var st = q('jdStreak'), best = q('jdBest'), meta = q('jdMeta');
    if (st) st.textContent = String(displayStreak(s));
    if (best) best.textContent = tr('best', { n: s.best });
    var r = s.results[t];
    var status = r === 'win' ? tr('won') : r === 'loss' ? tr('lost') : tr('idle');
    var codeEl = q('jdCode');
    if (codeEl && !codeEl.value) codeEl.value = codeFor(t);
    if (meta && _days[t]) renderDay(_days[t]);
    else if (meta && !meta.textContent) {
      meta.textContent = tr('meta', { d: t, s: status, c: codeFor(t) });
    }
  }

  function renderDay(day) {
    var meta = q('jdMeta');
    var t = today();
    var s = readStore();
    var st = s.results[day.date];
    var status = st === 'win' ? tr('won1') : st === 'loss' ? tr('lost1') : tr('idle1');
    if (meta) {
      meta.innerHTML = '<b>' + esc(day.setCode) + ' · ' + esc(day.setName) + '</b> · ' +
        esc(tr('collection', { n: day.pool.length })) + ' · ' + esc(tr('you')) + ': ' + esc(colorText(day.pairA)) +
        ' · ' + esc(tr('rival')) + ': ' + esc(colorText(day.pairB)) +
        ' · ' + esc(day.date === t ? tr('today', { d: day.date }) : day.date) + ' (' + esc(status) + ')';
    }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function shareText(date) {
    var code = codeFor(date);
    var base = location.href.split('?')[0];
    return tr('share', { d: date, c: code }) + '\n' + base + '?daily=' + code;
  }

  function copyShare(date) {
    var text = shareText(date);
    var done = function () { setStatus(tr('copied')); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch (e) { setStatus(tr('copyManual', { c: text.split('\n')[0] })); }
  }

  function play(date) {
    var btn = q('jdPlay');
    if (btn) btn.disabled = true;
    setStatus(tr('preparing', { d: date }));
    dayData(date).then(function (day) {
      renderDay(day);
      setStatus(tr('ready'));
      startDaily(day);
    }).catch(function (e) {
      setStatus(tr('loadFail', { e: (e && e.message) || e }));
    }).then(function () {
      if (btn) btn.disabled = false;
    });
  }

  function wire() {
    var playBtn = q('jdPlay'), shareBtn = q('jdShare'), loadBtn = q('jdLoad'), codeEl = q('jdCode');
    if (!playBtn) return;
    render();
    playBtn.addEventListener('click', function () { play(today()); });
    if (shareBtn) shareBtn.addEventListener('click', function () { copyShare(today()); });
    if (loadBtn && codeEl) loadBtn.addEventListener('click', function () {
      var date = dateFromCode(codeEl.value);
      if (!date) { setStatus(tr('badCode')); return; }
      codeEl.value = codeFor(date);
      setStatus(tr('codeOf', { d: date }));
      play(date);
    });
    if (codeEl) codeEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (loadBtn) loadBtn.click(); }
    });

    var m = /[?&]daily=([^&]+)/.exec(location.search);
    if (m) {
      var date = dateFromCode(decodeURIComponent(m[1]));
      if (date && codeEl) {
        codeEl.value = codeFor(date);
        setTimeout(function () { try { go('jugar'); } catch (e) { } }, 600);
        setStatus(tr('codeTap', { d: date }));
      }
    }

    /* La colección del día se prepara en segundo plano para enseñar los colores. */
    setTimeout(function () { dayData(today()).then(function (day) { renderDay(day); }, function () { }); }, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
  /* el idioma cambia sin recargar: se repinta el panel */
  document.addEventListener('langchange', function () {
    var l = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
    if (!NAME[l]) l = 'es';
    LG = l;
    render();
    if (_days[today()]) renderDay(_days[today()]);
  });

  window.__heraldDaily = {
    today: today, codeFor: codeFor, dateFromCode: dateFromCode, dayData: dayData,
    read: readStore, play: play,
    /* piezas que reutiliza la campaña: misma semilla, colección y mazos */
    helpers: { SETS: SETS, loadSet: loadSet, buildPool: buildPool, buildDeck: buildDeck,
      rng: rng, hash32: hash32, shuffled: shuffled, setName: setName }
  };
})();
