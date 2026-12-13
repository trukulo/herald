/* ============================================================
   Heraldo · metagame propio
   Panel «Metagame» en «Jugar», junto al historial: agrupa tus
   partidas guardadas (`herald_history_v1`) por pareja de colores
   y enseña partidas, victorias, porcentaje y turnos de media.
   Solo lectura: no toca el historial ni las reglas. Si este
   archivo no se carga, la web sigue igual.
   ============================================================ */
(function () {
  'use strict';

  var isCaptain = (window.__CAPTAIN_ONLY === true) ||
    (typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain');
  if (!isCaptain) return;

  var VERSION = '20261213b';
  var KEY = 'herald_history_v1';
  var COLORS = ['W', 'U', 'B', 'R', 'G'];

  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';

  var TX = {
    es: {
      eyebrow: 'Tus datos', title: 'Metagame',
      lede: 'Lo que dicen tus partidas, por pareja de colores. Solo cuenta este navegador.',
      empty: 'Todavía no hay partidas terminadas. Juega una y vuelve.',
      pair: 'Pareja', games: 'Partidas', wins: 'Ganadas', pct: '%', turns: 'Turnos',
      best: 'Mejor pareja: {p} ({x} %)', noPair: 'Sin color',
      few: 'Con menos de 5 partidas el número es solo una pista.',
      rivalTitle: 'Por rival', rival: 'Rival', rivalNone: 'Aún no hay partidas con rival.'
    },
    en: {
      eyebrow: 'Your data', title: 'Metagame',
      lede: 'What your games say, by colour pair. This browser only.',
      empty: 'No finished games yet. Play one and come back.',
      pair: 'Pair', games: 'Games', wins: 'Won', pct: '%', turns: 'Turns',
      best: 'Best pair: {p} ({x} %)', noPair: 'No colour',
      few: 'With fewer than 5 games the number is only a hint.',
      rivalTitle: 'By rival', rival: 'Rival', rivalNone: 'No games with a rival yet.'
    },
    fr: {
      eyebrow: 'Vos données', title: 'Métagame',
      lede: 'Ce que disent vos parties, par paire de couleurs. Ce navigateur seulement.',
      empty: 'Pas encore de partie terminée. Jouez-en une et revenez.',
      pair: 'Paire', games: 'Parties', wins: 'Gagnées', pct: '%', turns: 'Tours',
      best: 'Meilleure paire : {p} ({x} %)', noPair: 'Sans couleur',
      few: 'Avec moins de 5 parties, le chiffre n’est qu’une piste.',
      rivalTitle: 'Par rival', rival: 'Rival', rivalNone: 'Pas encore de partie avec un rival.'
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

  function games() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      return (s && Array.isArray(s.games)) ? s.games : [];
    } catch (e) { return []; }
  }
  function order(pair) {
    return String(pair || '').toUpperCase().split('')
      .filter(function (c, i, a) { return COLORS.indexOf(c) >= 0 && a.indexOf(c) === i; })
      .sort(function (a, b) { return COLORS.indexOf(a) - COLORS.indexOf(b); }).join('');
  }

  /* pareja → {n, w, turns} */
  function table(list) {
    var out = {}, orderKeys = [];
    list.forEach(function (x) {
      var p = order(x.pair || '');
      if (!out[p]) { out[p] = { key: p, n: 0, w: 0, turns: 0 }; orderKeys.push(p); }
      out[p].n++;
      if (x.win) out[p].w++;
      out[p].turns += (+x.turns || 0);
    });
    return orderKeys.map(function (k) { return out[k]; })
      .sort(function (a, b) { return (b.n - a.n) || (b.w / b.n - a.w / a.n); });
  }

  /* rival → {name, n, w}; las partidas sin nombre no entran */
  function rivals(list) {
    var out = {}, keys = [];
    list.forEach(function (x) {
      var n = String(x.rival || '').trim();
      if (!n) return;
      if (!out[n]) { out[n] = { name: n, n: 0, w: 0 }; keys.push(n); }
      out[n].n++;
      if (x.win) out[n].w++;
    });
    return keys.map(function (k) { return out[k]; })
      .sort(function (a, b) { return (b.n - a.n) || (b.w / b.n - a.w / a.n) || a.name.localeCompare(b.name); });
  }

  function paint() {
    var meta = document.getElementById('jmMeta');
    var box = document.getElementById('jmTable');
    if (!meta || !box) return;
    var rows = table(games());
    if (!rows.length) { meta.textContent = T('empty'); box.innerHTML = ''; return; }

    var total = rows.reduce(function (a, r) { return a + r.n; }, 0);
    var best = null;
    rows.forEach(function (r) {
      if (r.n >= 5 && (!best || r.w / r.n > best.w / best.n)) best = r;
    });
    meta.textContent = total + ' · ' + (best ? T('best', { p: best.key || T('noPair'), x: Math.round(best.w / best.n * 100) }) : T('few'));

    box.innerHTML = '<div class="jmrow jmhead"><span>' + esc(T('pair')) + '</span><span>' + esc(T('games')) +
      '</span><span>' + esc(T('wins')) + '</span><span>' + esc(T('pct')) + '</span><span>' + esc(T('turns')) + '</span></div>' +
      rows.map(function (r) {
        var pct = Math.round(r.w / r.n * 100);
        var avg = r.n ? Math.round(r.turns / r.n) : 0;
        return '<div class="jmrow">' +
          '<span class="jmpair">' + esc(r.key || T('noPair')) + '</span>' +
          '<span>' + r.n + '</span>' +
          '<span>' + r.w + '</span>' +
          '<span class="jmpct' + (pct >= 50 ? ' good' : '') + '">' + pct + ' %</span>' +
          '<span>' + avg + '</span>' +
          '</div>';
      }).join('');

    /* segunda tabla: contra cada personalidad (solo si hay nombres) */
    var rs = rivals(games());
    if (rs.length) {
      box.innerHTML += '<h4 style="margin:16px 0 0;font-size:14px">' + esc(T('rivalTitle')) + '</h4>' +
        '<div id="jmRival"><div class="jmrow jmhead jmr"><span>' + esc(T('rival')) + '</span><span>' + esc(T('games')) +
        '</span><span>' + esc(T('wins')) + '</span><span>' + esc(T('pct')) + '</span></div>' +
        rs.map(function (r) {
          var pct = Math.round(r.w / r.n * 100);
          return '<div class="jmrow jmr">' +
            '<span>' + esc(r.name) + '</span>' +
            '<span>' + r.n + '</span>' +
            '<span>' + r.w + '</span>' +
            '<span class="jmpct' + (pct >= 50 ? ' good' : '') + '">' + pct + ' %</span>' +
            '</div>';
        }).join('') + '</div>';
    }
  }

  function panelHtml() {
    return '<span class="eyebrow">' + esc(T('eyebrow')) + '</span>' +
      '<h3>' + esc(T('title')) + '</h3>' +
      '<p class="sm mu" style="margin:4px 0 0">' + esc(T('lede')) + '</p>' +
      '<p class="mu xs" id="jmMeta" style="margin:6px 0 0"></p>' +
      '<div id="jmTable"></div>';
  }

  function insert() {
    var sec = document.getElementById('jugar');
    if (!sec) return;
    if (!document.getElementById('jMeta')) {
      var box = document.createElement('div');
      box.className = 'panel';
      box.id = 'jMeta';
      box.style.marginTop = '14px';
      box.innerHTML = panelHtml();
      var anchor = document.getElementById('jHistory');
      if (anchor && anchor.parentNode === sec) sec.insertBefore(box, anchor.nextSibling);
      else sec.insertBefore(box, sec.firstChild);
    }
    paint();
  }

  function mount() {
    insert();
    var prev = window.onLangChange;
    window.onLangChange = function () {
      var r = typeof prev === 'function' ? prev.apply(this, arguments) : undefined;
      LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
      if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
      setTimeout(function () {
        var box = document.getElementById('jMeta');
        if (!box) { insert(); return; }
        box.innerHTML = panelHtml();
        paint();
      }, 0);
      return r;
    };
    addEventListener('herald:history', paint);
    var sec = document.getElementById('jugar');
    if (sec) {
      new MutationObserver(function () { if (!document.getElementById('jMeta')) insert(); })
        .observe(sec, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  addEventListener('load', mount);

  window.__heraldMeta = { version: VERSION, key: KEY, table: table, rivals: rivals, games: games };
})();
