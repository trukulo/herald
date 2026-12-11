/* ============================================================
   Campaña · tres duelos encadenados con la misma colección
   La colección es una de tus colecciones guardadas si eliges una;

   si no, sale de la fecha (la del día en que se empieza). No cambia
   entre capítulos. Tu mazo es siempre el mismo; el rival cambia
   de pareja de colores en cada capítulo. Lo ganado se guarda en
   localStorage y se retoma al recargar la página.
   ============================================================ */
(function () {
  'use strict';

  var LS = 'herald_campaign_v1';
  var LS_MEDALS = 'herald_campaign_medals_v1';
  var CHAPTERS = 3;
  var COLORS = 'WUBRG';
  var NAME = { W: 'blanco', U: 'azul', B: 'negro', R: 'rojo', G: 'verde' };

  var pending = null;   /* partida de campaña pendiente de empezar */
  var active = null;    /* partida de campaña en curso */
  var _data = {};       /* colección y mazos por fecha y colección */
  var lastData = null;  /* la última colección pintada, para repintar sin recargar */
  var colls = [];       /* colecciones guardadas, para el desplegable */

  function pad(n) { return String(n).length < 2 ? '0' + n : String(n); }

  function today() {
    try { if (window.__heraldDaily && window.__heraldDaily.today) return window.__heraldDaily.today(); } catch (e) { }
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* las piezas del desafío del día (semilla, colección y mazos) */
  function helpers() { return (window.__heraldDaily && window.__heraldDaily.helpers) || null; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>\"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function colorText(pair) {
    return (pair || []).map(function (c) { return NAME[c] || c; }).join(' + ');
  }

  /* ---------- colección guardada: copia y huella ---------- */

  function snapOf(c) {
    return { set: String((c && c.set) || '').toLowerCase(), name: String((c && c.name) || ''),
      packs: normPacks(c && c.packs) };
  }

  function normPacks(p) {
    var o = {};
    COLORS.split('').forEach(function (c) {
      var raw = (p && p[c]) || [];
      o[c] = (Array.isArray(raw) ? raw : []).map(function (x) {
        return String((x && x.name) || x || '');
      }).filter(Boolean);
    });
    return o;
  }

  function hash32(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  /* huella de la colección: set, nombre, colores y cartas */
  function collKey(c) {
    if (!c || !c.set) return '';
    return c.set + '|' + c.name + '|' + COLORS.split('').map(function (k) {
      return (c.packs[k] || []).slice().sort().join('/');
    }).join(';');
  }

  /* ---------- avance guardado ---------- */

  function read() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { }
    if (!s || typeof s !== 'object') s = {};
    if (typeof s.wins !== 'number' || s.wins < 0 || s.wins > CHAPTERS) s.wins = 0;
    if (typeof s.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) s.date = today();
    if (s.coll && typeof s.coll === 'object' && s.coll.set) s.coll = snapOf(s.coll);
    else s.coll = null;
    return s;
  }

  function write(s) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { } }

  /* ---------- medallas: una por campaña terminada ---------- */

  function medals() {
    var a = null;
    try { a = JSON.parse(localStorage.getItem(LS_MEDALS) || 'null'); } catch (e) { }
    return Array.isArray(a) ? a.filter(function (m) { return m && m.date; }) : [];
  }

  function addMedal(date, setCode, setName, collName) {
    var a = medals();
    a.push({ date: date, set: setCode || '', name: setName || '', coll: collName || '', on: today() });
    if (a.length > 100) a = a.slice(-100);
    try { localStorage.setItem(LS_MEDALS, JSON.stringify(a)); } catch (e) { }
  }

  /* ---------- colección y mazos de la campaña ---------- */

  /* mazos de los tres capítulos a partir de una colección ya resuelta */
  function finish(h, key, d) {
    var base = d.source === 'collection' ? collKey(d.coll) : d.date;
    var mineName = d.source === 'collection'
      ? 'Campaña · «' + (d.collName || d.setName) + '» · ' + d.pairA.join('')
      : 'Campaña · ' + d.setName + ' · ' + d.pairA.join('');
    d.mine = h.buildDeck(d.pool, d.pairA, h.hash32(base + '|campaign|yo'),
      mineName, d.setCode);
    /* el rival sube de nivel: el capítulo 1 juega sin raras ni míticas, el 2 sin
       míticas y el 3 con todo lo que tenga. Así la dificultad crece sin tocar
       las reglas ni regalar vidas. */
    d.level = ['sin raras ni míticas', 'sin míticas', 'con todo'];
    d.opp = d.pairs.map(function (pair, i) {
      var pool_i = d.rivalPool.filter(function (c) {
        var rr = String(c.rarity || '').toLowerCase();
        if (i === 0) return rr !== 'rare' && rr !== 'mythic';
        if (i === 1) return rr !== 'mythic';
        return true;
      });
      return h.buildDeck(pool_i, pair, h.hash32(base + '|campaign|' + i),
        'Rival · capítulo ' + (i + 1) + ' · ' + pair.join(''), d.setCode);
    });
    _data[key] = d;
    return d;
  }

  /* tres parejas de colores con los tres colores que sobran */
  function restPairs(pairA, r) {
    var rest = COLORS.split('').filter(function (c) { return pairA.indexOf(c) < 0; });
    if (r) rest = r(rest);
    return [[rest[0], rest[1]], [rest[0], rest[2]], [rest[1], rest[2]]];
  }

  function dataForDaily(h, state, key) {
    var date = state.date;
    var seed = h.hash32('herald-campaign|' + date);
    var setCode = h.SETS[seed % h.SETS.length];
    return h.loadSet(setCode).then(function (cards) {
      var r = h.rng(seed);
      var pool = h.buildPool(cards, r);
      var order = h.shuffled(COLORS.split(''), r);
      var pairA = order.slice(0, 2).sort();
      return finish(h, key, {
        date: date, setCode: setCode, setName: h.setName(setCode), pool: pool,
        rivalPool: pool, pairA: pairA, pairs: restPairs(pairA, null),
        source: 'day', coll: null
      });
    });
  }

  function dataForCollection(h, state, key) {
    var coll = state.coll;
    var date = state.date;
    return h.loadSet(coll.set).then(function (cards) {
      var by = {};
      cards.forEach(function (c) { by[String(c.name).toLowerCase()] = c; });
      var seen = {}, pool = [];
      COLORS.split('').forEach(function (col) {
        (coll.packs[col] || []).forEach(function (n) {
          var c = by[String(n).toLowerCase()];
          if (!c || seen[c.name] || c.land) return;
          seen[c.name] = 1;
          pool.push(c);
        });
      });
      if (!pool.length) throw new Error('la colección no tiene cartas de ' + coll.set.toUpperCase());
      /* tus colores: los dos que más cartas aportan */
      var count = {};
      COLORS.split('').forEach(function (k) { count[k] = 0; });
      pool.forEach(function (c) { (c.ci || []).forEach(function (k) { if (count[k] != null) count[k]++; }); });
      var order = COLORS.split('').filter(function (k) { return count[k] > 0; }).sort(function (a, b) {
        return count[b] - count[a] || COLORS.indexOf(a) - COLORS.indexOf(b);
      });
      var pairA;
      if (order.length >= 2) pairA = order.slice(0, 2).sort();
      else pairA = [order[0] || 'W', (order[0] === 'W' ? 'U' : 'W')].sort();
      var seed = h.hash32('herald-campaign|' + collKey(coll));
      var r = h.rng(seed);
      return finish(h, key, {
        date: date, setCode: coll.set.toUpperCase(), setName: h.setName(coll.set.toUpperCase()), pool: pool,
        rivalPool: h.buildPool(cards, r), pairA: pairA, pairs: restPairs(pairA, null),
        source: 'collection', coll: coll, collName: coll.name
      });
    });
  }

  function dataFor(state) {
    if (typeof state === 'string') state = { date: state, coll: null };
    state = state || read();
    var coll = state.coll || null;
    var key = state.date + '|' + (coll ? hash32(collKey(coll)) : 'day');
    if (_data[key]) return Promise.resolve(_data[key]);
    var h = helpers();
    if (!h) return Promise.reject(new Error('no está el desafío del día'));
    if (coll) {
      /* si la colección ya no sirve, se juega con la del día */
      return dataForCollection(h, { date: state.date, coll: coll }, key)
        .catch(function () { return dataForDaily(h, { date: state.date }, key); });
    }
    return dataForDaily(h, { date: state.date }, key);
  }

  /* ---------- juego ---------- */

  function win(g) {
    var s = read();
    if (s.date !== g.date || s.wins >= CHAPTERS) return;
    s.wins++;
    write(s);
    if (s.wins >= CHAPTERS) {
      var d = (lastData && lastData.date === s.date && collKey(lastData.coll) === collKey(s.coll))
        ? lastData : null;
      addMedal(s.date, d && d.setCode, d && d.setName, d && d.collName);
    }
    render();
  }

  function hook() {
    var tries = 0;
    (function step() {
      if (typeof window.startGame === 'function' && !window.__campaignStart) {
        var b = window.startGame;
        window.startGame = function () {
          var p = pending; pending = null; active = p;
          return b.apply(this, arguments);
        };
        window.__campaignStart = true;
      }
      if (typeof window.endGame === 'function' && !window.__campaignEnd) {
        var e = window.endGame;
        window.endGame = function (winner) {
          var g = active; active = null;
          var r = e.apply(this, arguments);
          try { if (g && winner === 'you') win(g); } catch (err) { }
          return r;
        };
        window.__campaignEnd = true;
      }
      if ((!window.__campaignStart || !window.__campaignEnd) && tries++ < 40) setTimeout(step, 400);
    })();
  }

  /* ---------- panel ---------- */

  function q(id) { return document.getElementById(id); }
  function setStatus(msg) { var el = q('cmStatus'); if (el) el.textContent = msg || ''; }

  function collsIndex(coll) {
    if (!coll) return -1;
    var k = collKey(coll);
    for (var i = 0; i < colls.length; i++) if (collKey(snapOf(colls[i])) === k) return i;
    return -1;
  }

  function collsOptions(sel) {
    if (!sel) return;
    var s = read();
    var html = '<option value="">Colección del día</option>';
    colls.forEach(function (c, i) {
      html += '<option value="' + i + '">' + esc(c.name || ('Colección ' + (i + 1))) +
        (c.set ? ' · ' + esc(String(c.set).toUpperCase()) : '') + '</option>';
    });
    sel.innerHTML = html;
    var k = collsIndex(s.coll);
    sel.value = k >= 0 ? String(k) : '';
  }

  function render(d) {
    if (d) lastData = d;
    else if (lastData && lastData.date === read().date &&
      collKey(lastData.coll) === collKey(read().coll)) d = lastData;
    var s = read();
    var wins = q('cmWins'), meta = q('cmMeta'), list = q('cmList'), play = q('cmPlay');
    if (wins) wins.textContent = String(s.wins);
    if (play) {
      play.disabled = s.wins >= CHAPTERS;
      play.textContent = s.wins >= CHAPTERS ? 'Campaña terminada'
        : s.wins === 0 ? 'Empezar campaña' : 'Continuar · capítulo ' + (s.wins + 1);
    }
    if (meta) {
      if (d) {
        var src = d.source === 'collection'
          ? 'colección «' + esc(d.collName || 'sin nombre') + '» · ' + d.pool.length + ' cartas'
          : 'colección de ' + d.pool.length + ' cartas';
        meta.innerHTML = '<b>' + esc(d.setCode) + ' · ' + esc(d.setName) + '</b> · ' + src +
          ' · tu mazo: ' + esc(colorText(d.pairA)) +
          ' · ganados ' + s.wins + ' de ' + CHAPTERS;
      } else {
        meta.textContent = 'Ganados ' + s.wins + ' de ' + CHAPTERS;
      }
    }
    if (list) {
      list.innerHTML = (d ? d.pairs : [null, null, null]).map(function (pair, i) {
        var tag = i < s.wins ? 'ganado' : (i === s.wins && s.wins < CHAPTERS) ? 'en curso' : 'pendiente';
        var captain = d && d.opp[i] && (d.opp[i].captain || d.opp[i].commander);
        return '<li style="margin:2px 0"><b>Capítulo ' + (i + 1) + '</b> · ' +
          (pair ? esc(colorText(pair)) : '—') +
          (d && d.level && d.level[i] ? ' · ' + esc(d.level[i]) : '') +
          (captain ? ' · heraldo: ' + esc(captain) : '') + ' · ' + tag + '</li>';
      }).join('');
    }
    var meds = q('cmMedals');
    if (meds) {
      var a = medals();
      var last = a[a.length - 1];
      meds.textContent = a.length
        ? 'Medallas: ' + a.length + ' · última: ' + (last.set || '?') +
          (last.name ? ' · ' + last.name : '') +
          (last.coll ? ' · «' + last.coll + '»' : '') + ' (' + last.date + ')'
        : 'Sin medallas todavía: termina los tres capítulos para ganar una.';
    }
  }

  function play() {
    if (!helpers()) { setStatus('No se pudo cargar la campaña.'); return; }
    var s = read();
    if (s.wins >= CHAPTERS) { setStatus('La campaña está terminada. Pulsa «Nueva campaña».'); return; }
    write(s);
    var n = s.wins + 1;
    var btn = q('cmPlay');
    if (btn) btn.disabled = true;
    setStatus('Preparando la colección…');
    dataFor(s).then(function (d) {
      render(d);
      pending = { date: s.date, chapter: n };
      setStatus('Capítulo ' + n + ' de ' + CHAPTERS + ': rival ' + colorText(d.pairs[n - 1]) + '.');
      try { startGame(d.mine, d.opp[n - 1], 'duel'); } catch (e) {
        pending = null;
        setStatus('No se pudo empezar: ' + ((e && e.message) || e));
      }
    }).catch(function (e) {
      setStatus('No se pudo cargar: ' + ((e && e.message) || e));
    }).then(function () { if (btn) btn.disabled = read().wins >= CHAPTERS; });
  }

  function restart() {
    var s = read();
    if (s.wins > 0 && !window.confirm('¿Empezar una campaña nueva? Se pierde el avance (' + s.wins + ' de ' + CHAPTERS + ').')) return;
    write({ date: today(), wins: 0, coll: s.coll });
    setStatus('Campaña nueva. Pulsa «Empezar campaña».');
    lastData = null;
    render();
    dataFor(read()).then(render, function () { });
  }

  function changeColl() {
    var sel = q('cmColl');
    if (!sel) return;
    var s = read();
    var i = parseInt(sel.value, 10);
    var next = (sel.value !== '' && i >= 0 && colls[i]) ? snapOf(colls[i]) : null;
    if (collKey(next) === collKey(s.coll)) return;
    if (s.wins > 0 && !window.confirm('Cambiar de colección reinicia el avance (' + s.wins + ' de ' + CHAPTERS + '). ¿Seguir?')) {
      collsOptions(sel);
      return;
    }
    write({ date: today(), wins: 0, coll: next });
    lastData = null;
    setStatus(next ? 'Colección «' + (next.name || 'sin nombre') + '». Pulsa «Empezar campaña».'
      : 'Colección del día. Pulsa «Empezar campaña».');
    render();
    dataFor(read()).then(render, function () {
      setStatus('No se pudo cargar esa colección. Se juega con la del día.');
    });
  }

  function loadColls(attempt) {
    attempt = attempt || 0;
    var C = window.__capColl;
    if (C && C.reload) {
      return C.reload().then(function () {
        try { colls = C.list() || []; } catch (e) { colls = []; }
        return colls;
      }, function () { colls = []; return colls; });
    }
    if (attempt > 20) return Promise.resolve(colls);
    return new Promise(function (res) { setTimeout(res, 250); }).then(function () {
      return loadColls(attempt + 1);
    });
  }

  function wire() {
    var playBtn = q('cmPlay');
    if (!playBtn) return;
    hook();
    render();
    playBtn.addEventListener('click', play);
    var newBtn = q('cmNew');
    if (newBtn) newBtn.addEventListener('click', restart);
    var sel = q('cmColl');
    if (sel) sel.addEventListener('change', changeColl);
    var s = read();
    /* las colecciones guardadas se leen al cargar el editor */
    loadColls().then(function () {
      collsOptions(sel);
      var k = collsIndex(s.coll);
      if (s.coll && k < 0) {
        /* la colección elegida ya no está: se vuelve a la del día */
        write({ date: s.date, wins: s.wins, coll: null });
        setStatus('La colección elegida ya no está guardada. Se juega con la del día.');
      }
      render();
    });
    /* la colección se prepara en segundo plano para enseñar los colores */
    dataFor(read()).then(function (d) {
      render(d);
      if (q('cmStatus') && /No se pudo cargar/.test(q('cmStatus').textContent)) setStatus('');
    }, function () { setStatus('No se pudo cargar la colección.'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  window.__heraldCampaign = {
    read: read, write: write, dataFor: dataFor, play: play, restart: restart,
    chapters: CHAPTERS, render: render, collections: function () { return colls; },
    setCollection: function (i) {
      var sel = q('cmColl');
      if (sel) { sel.value = i == null ? '' : String(i); changeColl(); }
    }
  };
})();
