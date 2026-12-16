/* ============================================================
   Heraldo · historial de partidas
   Cada partida terminada deja una línea en `localStorage`
   (`herald_history_v1`): resultado, rival, mazo, turnos, vida y
   fecha. El panel «Historial» sale en «Jugar», con el total, el
   porcentaje de victorias y las últimas 15 partidas.
   No cambia reglas ni la IA: se engancha a `endGame` y lee la
   mesa cuando la partida acaba. Si este archivo no se carga, la
   web sigue igual.
   ============================================================ */
(function () {
  'use strict';

  var isCaptain = (window.__CAPTAIN_ONLY === true) ||
    (typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain');
  if (!isCaptain) return;

  var VERSION = '20261213e';
  var KEY = 'herald_history_v1';
  var MAX = 60;      /* se guardan las últimas 60 partidas */
  var SHOW = 15;     /* en pantalla se ven 15 */

  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';

  var TX = {
    es: {
      eyebrow: 'Tus partidas', title: 'Historial',
      stats: '{n} partidas · {w} ganadas ({p} %)', stats1: '1 partida · {w} ganadas ({p} %)',
      empty: 'Todavía no hay partidas terminadas.',
      won: 'Ganada', lost: 'Perdida', rival: 'Rival', turns: 'T{t}',
      clear: 'Borrar historial', note: 'Se guarda en este navegador, sin servidor.',
      confirm: '¿Borrar el historial de partidas? No se puede deshacer.', done: 'Historial borrado.'
    },
    en: {
      eyebrow: 'Your games', title: 'History',
      stats: '{n} games · {w} won ({p} %)', stats1: '1 game · {w} won ({p} %)',
      empty: 'No finished games yet.',
      won: 'Won', lost: 'Lost', rival: 'Rival', turns: 'T{t}',
      clear: 'Clear history', note: 'Kept in this browser, with no server.',
      confirm: 'Clear the game history? This cannot be undone.', done: 'History cleared.'
    },
    fr: {
      eyebrow: 'Vos parties', title: 'Historique',
      stats: '{n} parties · {w} gagnées ({p} %)', stats1: '1 partie · {w} gagnées ({p} %)',
      empty: 'Pas encore de partie terminée.',
      won: 'Gagnée', lost: 'Perdue', rival: 'Rivale', turns: 'T{t}',
      clear: 'Effacer l’historique', note: 'Gardé dans ce navigateur, sans serveur.',
      confirm: 'Effacer l’historique des parties ? Action irréversible.', done: 'Historique effacé.'
    }
  };

  function T(k, v) {
    var s = (TX[LG] || TX.es)[k] || (TX.es[k] || k);
    return String(s).replace(/\{(\w+)\}/g, function (m, k2) {
      return (v && v[k2] != null) ? String(v[k2]) : m;
    });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function g() { return (typeof G !== 'undefined' && G) ? G : (window.G || null); }

  function read() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && Array.isArray(s.games)) return s;
    } catch (e) {}
    return { games: [] };
  }
  function write(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function when(t) {
    var d = new Date(t);
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) +
      ' · ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* El rival con personalidad se guarda al empezar la partida: la capa
     `herald_rival.js` borra `RIVAL.current` al cerrar el diálogo, antes de que
     este historial lo lea. Se engancha a `RIVAL.begin` y se queda el nombre. */
  var rivalNow = '';
  /* `RIVAL.current` es el id del rival («bravo», «muro»…); el nombre sale de
     `RIVAL.persona(id)` */
  function rivalName() {
    try {
      var R = window.RIVAL;
      if (!R || !R.current) return '';
      var p = (typeof R.persona === 'function') ? R.persona(R.current) : null;
      if (p && p.name) return String(p.name);
      return String((R.current && R.current.name) || '');
    } catch (e) { return ''; }
  }
  function captureRival() {
    var n = rivalName();
    if (n) rivalNow = n;
  }
  /* Algunos arranques (el desafío del día) no pasan por el enganche del rival y
     la partida se juega sin personalidad. Se pide una vez por partida: si ya
     hay rival, `begin` no hace nada. */
  var rivalTries = 0;
  function ensureRival() {
    var R = window.RIVAL;
    if (!R || rivalNow || rivalTries > 20) return;
    /* `G` no cuelga de `window`: se mira con typeof */
    var live = false;
    try { live = (typeof G !== 'undefined' && G && G.you && G.ai && !G.over); } catch (e) { live = false; }
    if (!live) { rivalTries = 0; return; }
    rivalTries++;
    try { if (!R.current && typeof R.begin === 'function') R.begin(); } catch (e) {}
    captureRival();
  }
  function hookRival() {
    var R = window.RIVAL;
    if (!R || typeof R.begin !== 'function' || R.begin.__jh) return;
    var base = R.begin;
    R.begin = function () {
      var r = base.apply(this, arguments);
      try { captureRival(); } catch (e) {}
      return r;
    };
    R.begin.__jh = true;
  }

  /* ---------- apunte al terminar la partida ---------- */
  /* Varias capas envuelven `endGame` y una puede dejar fuera el envoltorio de
     otra, así que el apunte no va por ahí: se mira el diálogo de fin de partida
     (`#jOver`), que el motor enciende siempre. */
  function winnerOf() {
    try {
      var el = document.getElementById('jOverT');
      if (el && typeof t === 'function') {
        var tx = el.textContent.trim();
        if (tx === t('game.drawT').trim()) return 'draw';       /* tablas: no es ni victoria ni derrota */
        return tx === t('game.youWin').trim() ? 'you' : 'ai';
      }
    } catch (e) {}
    var s = g();
    if (s && s.you && s.ai) return (s.you.life > 0 && s.ai.life <= 0) ? 'you' : 'ai';
    return 'ai';
  }

  /* pareja de colores del mazo: la que trae el nombre («… · UW»), `identity` o,
     si no, la que suman sus cartas no tierra (dos colores con más cartas) */
  function pairOf(deck) {
    var d = deck || {}, out = '';
    var m = /·\s*([WUBRG]{1,5})\s*$/.exec(String(d.name || ''));
    if (m) out = m[1];
    if (!out) {
      var id = String(d.identity || d.colors || '').toUpperCase().replace(/[^WUBRG]/g, '');
      if (id) out = id;
    }
    if (!out) {
      var counts = {};
      try {
        var reg = (typeof CARD !== 'undefined') ? CARD : null;
        (d.cards || []).forEach(function (n) {
          var c = reg && reg[n];
          if (!c || c.land) return;
          var ci = (c.ci || [])[0];
          if (ci) counts[ci] = (counts[ci] || 0) + 1;
        });
      } catch (e) {}
      out = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 2).join('');
    }
    var ORDER = 'WUBRG';
    return out.toUpperCase().split('')
      .filter(function (c, i, a) { return ORDER.indexOf(c) >= 0 && a.indexOf(c) === i; })
      .sort(function (a, b) { return ORDER.indexOf(a) - ORDER.indexOf(b); }).join('');
  }

  function snap(winner) {
    var s = g();
    if (!s || !s.you) return;
    var d = s.you.deck || {};
    var rival = rivalName() || rivalNow;
    /* el nombre se guarda cuando la partida aún está viva (ver `hookRival`) */
    var rec = {
      t: Date.now(),
      win: winner === 'you',
      mode: s.mode || 'duel',
      turns: +s.turnNo || 0,
      life: (s.you.life == null ? null : s.you.life),
      foe: (s.ai && s.ai.life != null) ? s.ai.life : null,
      rival: String(rival || ''),
      deck: String(d.name || ''),
      set: String(d.setCode || d.set || '').toLowerCase(),
      pair: pairOf(d)
    };
    var st = read();
    var last = st.games[0];
    /* varias capas envuelven endGame: el mismo final no se apunta dos veces */
    if (last && last.win === rec.win && rec.t - last.t < 3000) return;
    st.games.unshift(rec);
    if (st.games.length > MAX) st.games.length = MAX;
    write(st);
    rivalNow = '';
    rivalTries = 0;
    paint();
    try { window.dispatchEvent(new CustomEvent('herald:history')); } catch (e) {}
  }

  var recorded = false;
  function hook() {
    var ov = document.getElementById('jOver');
    if (!ov || ov.__jh) return;
    ov.__jh = true;
    new MutationObserver(function () {
      if (ov.classList.contains('on')) {
        if (recorded) return;
        recorded = true;
        setTimeout(function () { try { var w = winnerOf(); if (w !== 'draw') snap(w); } catch (e) {} }, 0);
      } else {
        recorded = false;   /* partida nueva: el diálogo se apaga */
      }
    }).observe(ov, { attributes: true, attributeFilter: ['class'] });
  }

  /* ---------- panel ---------- */
  function rowHtml(x) {
    var who = x.rival ? esc(x.rival) : esc(T('rival'));
    if (x.deck) who += ' <em>· ' + esc(x.deck) + '</em>';
    return '<div class="jhrow">' +
      '<b class="' + (x.win ? 'win' : 'loss') + '">' + esc(T(x.win ? 'won' : 'lost')) + '</b>' +
      '<span class="jhwho">' + who + '</span>' +
      '<span class="jhturns">' + esc(T('turns', { t: x.turns })) + '</span>' +
      '<span class="jhdate">' + esc(when(x.t)) + '</span>' +
      '</div>';
  }

  function paint() {
    var meta = document.getElementById('jhMeta');
    var list = document.getElementById('jhList');
    if (!meta || !list) return;
    var games = read().games;
    var w = games.filter(function (x) { return x.win; }).length;
    meta.textContent = games.length
      ? T(games.length === 1 ? 'stats1' : 'stats', { n: games.length, w: w, p: Math.round(w / games.length * 100) })
      : T('empty');
    list.innerHTML = games.slice(0, SHOW).map(rowHtml).join('');
  }

  function panelHtml() {
    return '<span class="eyebrow">' + esc(T('eyebrow')) + '</span>' +
      '<h3>' + esc(T('title')) + '</h3>' +
      '<p class="sm mu" id="jhMeta" style="margin:4px 0 0">' + esc(T('empty')) + '</p>' +
      '<div id="jhList"></div>' +
      '<div class="row" style="margin-top:10px;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<button class="btn sec sm" type="button" id="jhClear">' + esc(T('clear')) + '</button>' +
        '<span class="mu xs">' + esc(T('note')) + '</span>' +
      '</div>';
  }

  function insert() {
    var sec = document.getElementById('jugar');
    if (!sec) return;
    if (!document.getElementById('jHistory')) {
      var box = document.createElement('div');
      box.className = 'panel';
      box.id = 'jHistory';
      box.style.marginTop = '14px';
      box.innerHTML = panelHtml();
      var anchor = document.getElementById('jCampaign');
      if (anchor && anchor.parentNode === sec) sec.insertBefore(box, anchor.nextSibling);
      else sec.appendChild(box);
    }
    var btn = document.getElementById('jhClear');
    if (btn && !btn.__jh) {
      btn.__jh = true;
      btn.addEventListener('click', function () {
        try { if (!window.confirm(T('confirm'))) return; } catch (e) {}
        write({ games: [] });
        paint();
        try { window.dispatchEvent(new CustomEvent('herald:history')); } catch (e) {}
      });
    }
    paint();
  }

  function mount() {
    hook();
    hookRival();
    setInterval(ensureRival, 900);
    insert();
    var prev = window.onLangChange;
    window.onLangChange = function () {
      var r = typeof prev === 'function' ? prev.apply(this, arguments) : undefined;
      LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
      if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
      setTimeout(function () {
        var box = document.getElementById('jHistory');
        if (!box) { insert(); return; }
        box.innerHTML = panelHtml();
        insert();
      }, 0);
      return r;
    };
    var sec = document.getElementById('jugar');
    if (sec) {
      new MutationObserver(function () {
        if (!document.getElementById('jHistory')) insert();
      }).observe(sec, { childList: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  addEventListener('load', mount);

  window.__heraldHistory = { version: VERSION, key: KEY, get games() { return read().games; },
    get rival() { return rivalNow; },
    pairOf: pairOf, record: snap,
    clear: function () {
      write({ games: [] }); paint();
      try { window.dispatchEvent(new CustomEvent('herald:history')); } catch (e) {}
    } };
})();
