/* ============================================================
   Variantes con logros (idea 8)
   Retos opcionales y medallas por partida.

   · Cada partida propone tres retos sacados de una lista fija.
     El jugador los ve en un panel pequeño y puede apagarlos.
   · Al ganar se comprueban: cada reto cumplido da una medalla.
     Las medallas se guardan en el navegador y se cuentan.
   · No cambia reglas, mazos, vidas ni la IA. Solo lee la mesa
     y apunta el resultado.
   ============================================================ */
(function () {
  'use strict';

  var VERSION = '20261211c';
  var OFF_KEY = 'herald_retos_off';
  var MED_KEY = 'herald_medals_v1';
  var OPEN_MS = 12000;
  var POLL_MS = 700;

  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';
  function readLang() {
    var l = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
    LG = ['es', 'en', 'fr'].indexOf(l) >= 0 ? l : 'es';
  }

  var TX = {
    es: {
      title: 'Retos de la partida', close: 'Cerrar los retos', open: 'Abrir los retos',
      hint: 'Se comprueban al ganar.', none: 'Sin retos en esta partida.',
      off: 'Retos apagados.', on: 'Retos encendidos.', enable: 'Encender retos', disable: 'Apagar retos',
      victory: 'Victoria · {n} de 3 retos', defeat: 'Derrota · sin medallas',
      medals: 'Medallas: {n}', newMedal: 'Nueva medalla: {s}',
      empty: 'Empieza una partida para ver los retos.'
    },
    en: {
      title: 'Game challenges', close: 'Close the challenges', open: 'Open the challenges',
      hint: 'Checked when you win.', none: 'No challenges this game.',
      off: 'Challenges off.', on: 'Challenges on.', enable: 'Turn challenges on', disable: 'Turn challenges off',
      victory: 'Victory · {n} of 3 challenges', defeat: 'Defeat · no medals',
      medals: 'Medals: {n}', newMedal: 'New medal: {s}',
      empty: 'Start a game to see the challenges.'
    },
    fr: {
      title: 'Défis de la partie', close: 'Fermer les défis', open: 'Ouvrir les défis',
      hint: 'Vérifiés à la victoire.', none: 'Aucun défi cette partie.',
      off: 'Défis désactivés.', on: 'Défis activés.', enable: 'Activer les défis', disable: 'Désactiver les défis',
      victory: 'Victoire · {n} défis sur 3', defeat: 'Défaite · sans médailles',
      medals: 'Médailles : {n}', newMedal: 'Nouvelle médaille : {s}',
      empty: 'Lance une partie pour voir les défis.'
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

  function g() { return (typeof G !== 'undefined' && G) ? G : null; }

  /* ---------- retos ---------- */

  var POOL = [
    {
      id: 'swift',
      label: {
        es: 'Gana en el turno 8 o antes',
        en: 'Win on turn 8 or earlier',
        fr: 'Gagne au tour 8 ou avant'
      },
      test: function (s) { return s.turn > 0 && s.turn <= 8; }
    },
    {
      id: 'clean',
      label: {
        es: 'Gana sin criaturas tuyas en el cementerio',
        en: 'Win with no creatures of yours in the graveyard',
        fr: 'Gagne sans créature à toi au cimetière'
      },
      test: function (s) { return s.gyCreatures === 0; }
    },
    {
      id: 'healthy',
      label: {
        es: 'Gana con 15 vidas o más',
        en: 'Win with 15 life or more',
        fr: 'Gagne avec 15 points de vie ou plus'
      },
      test: function (s) { return s.life >= 15; }
    },
    {
      id: 'empty',
      label: {
        es: 'Gana con la mano vacía',
        en: 'Win with an empty hand',
        fr: 'Gagne avec une main vide'
      },
      test: function (s) { return s.hand === 0; }
    },
    {
      id: 'board',
      label: {
        es: 'Gana con 3 criaturas o más en tu campo',
        en: 'Win with 3 or more creatures on your battlefield',
        fr: 'Gagne avec 3 créatures ou plus sur ton champ'
      },
      test: function (s) { return s.creatures >= 3; }
    },
    {
      id: 'library',
      label: {
        es: 'Gana con 10 cartas o más en tu biblioteca',
        en: 'Win with 10 or more cards in your library',
        fr: 'Gagne avec 10 cartes ou plus dans ta bibliothèque'
      },
      test: function (s) { return s.lib >= 10; }
    },
    {
      id: 'edge',
      label: {
        es: 'Gana con 3 vidas o menos',
        en: 'Win with 3 life or less',
        fr: 'Gagne avec 3 points de vie ou moins'
      },
      test: function (s) { return s.life >= 1 && s.life <= 3; }
    },
    {
      id: 'rich',
      label: {
        es: 'Gana con 25 vidas o más',
        en: 'Win with 25 life or more',
        fr: 'Gagne avec 25 points de vie ou plus'
      },
      test: function (s) { return s.life >= 25; }
    }
  ];

  function byId(id) {
    for (var i = 0; i < POOL.length; i++) if (POOL[i].id === id) return POOL[i];
    return null;
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pick(n) {
    var ids = POOL.map(function (c) { return c.id; });
    return shuffle(ids).slice(0, n);
  }

  function isCreatureCard(c) {
    return !!(c && c.card && c.card.creature && !c.card.land);
  }

  function state() {
    var s = g();
    if (!s) return null;
    var you = s.you;
    if (!you) return null;
    var bf = you.bf || [], gy = you.gy || [];
    return {
      turn: Number(s.turnNo) || 0,
      life: Number(you.life) || 0,
      hand: (you.hand || []).length,
      lib: (you.lib || []).length,
      creatures: bf.filter(isCreatureCard).length,
      gyCreatures: gy.filter(isCreatureCard).length
    };
  }

  function active() {
    var s = g();
    return !!(s && s.you && s.ai && !s.over && !s.auto && !window.__simFast);
  }

  /* ---------- medallas ---------- */

  function readMedals() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(MED_KEY) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    d.n = Number(d.n) || 0;
    d.games = Number(d.games) || 0;
    d.wins = Number(d.wins) || 0;
    d.by = (d.by && typeof d.by === 'object') ? d.by : {};
    d.last = Array.isArray(d.last) ? d.last : [];
    return d;
  }

  function writeMedals(d) {
    try { localStorage.setItem(MED_KEY, JSON.stringify(d)); } catch (e) {}
  }

  function addMedal(id) {
    var d = readMedals();
    d.n++;
    d.by[id] = (Number(d.by[id]) || 0) + 1;
    d.last.push({ id: id, t: Date.now() });
    if (d.last.length > 200) d.last = d.last.slice(-200);
    writeMedals(d);
    return d;
  }

  /* ---------- estado de la partida ---------- */

  var game = null;        /* { ids, done, settled, won, started } */
  var userOff = false;
  try { userOff = localStorage.getItem(OFF_KEY) === '1'; } catch (e) {}

  var panel = null, bodyEl = null, footEl = null, tab = null, countEl = null;
  var hideTimer = 0;

  function totalMedals() { return readMedals().n; }

  function reset() {
    game = { ids: pick(3), done: {}, settled: false, won: false, started: false };
    if (panel) panel.classList.remove('is-open');
    if (tab) { tab.classList.remove('is-shown'); tab.classList.remove('has-new'); }
    if (countEl) countEl.textContent = '0/3';
  }

  function checkDone() {
    var s = state();
    if (!s || !game) return {};
    var out = {};
    game.ids.forEach(function (id) {
      var c = byId(id);
      if (!c) return;
      try { out[id] = !!c.test(s); } catch (e) { out[id] = false; }
    });
    return out;
  }

  function settle(winner) {
    if (!game || game.settled) return;
    var s = state();
    if (!s) return;
    game.settled = true;
    game.won = (winner === 'you');

    var d = readMedals();
    d.games++;
    if (game.won) d.wins++;
    writeMedals(d);

    if (game.won) {
      game.ids.forEach(function (id) {
        var c = byId(id);
        if (!c) return;
        var ok = false;
        try { ok = !!c.test(s); } catch (e) {}
        if (ok) { game.done[id] = true; addMedal(id); }
      });
    }

    var n = 0;
    game.ids.forEach(function (id) { if (game.done[id]) n++; });
    if (countEl) countEl.textContent = n + '/3';
    if (tab) tab.classList.toggle('has-new', n > 0);
    render();
    open(true);
    clearTimeout(hideTimer);
  }

  /* ---------- panel ---------- */

  function q(id) { return document.getElementById(id); }

  function inSide() { return !!(panel && panel.classList.contains('in-side')); }
  function ensureDom() {
    if (panel) return;
    readLang();
    panel = document.createElement('div');
    panel.className = 'ha-panel';
    panel.id = 'haPanel';
    panel.setAttribute('aria-label', T('title'));
    panel.innerHTML =
      '<div class="ha-head"><span class="ha-title">🏅 ' + esc(T('title')) + '</span>' +
      '<button type="button" class="ha-close" aria-label="' + esc(T('close')) + '">×</button></div>' +
      '<div class="ha-body" id="haBody"></div>' +
      '<div class="ha-foot"><span class="ha-medals" id="haMedals"></span>' +
      '<button type="button" class="ha-toggle" id="haToggle"></button></div>';
    var host = q('jRetosHost');
    if (host) {
      /* panel lateral único: sin ventana flotante ni pestaña aparte */
      panel.classList.add('in-side', 'is-open');
      panel.setAttribute('role', 'region');
      host.appendChild(panel);
    } else {
      panel.setAttribute('role', 'dialog');
      document.body.appendChild(panel);
      tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'ha-tab';
      tab.id = 'haTab';
      tab.innerHTML = '🏅<i id="haCount">0/3</i>';
      tab.setAttribute('aria-label', T('open'));
      tab.addEventListener('click', function () { open(true); });
      document.body.appendChild(tab);
      countEl = q('haCount');
    }
    bodyEl = q('haBody');
    footEl = q('haMedals');
    panel.querySelector('.ha-close').addEventListener('click', function () { open(false); });

    q('haToggle').addEventListener('click', function () {
      userOff = !userOff;
      try { localStorage.setItem(OFF_KEY, userOff ? '1' : '0'); } catch (e) {}
      if (userOff) { if (game && !game.settled) reset(); }
      render();
    });
  }

  function render() {
    ensureDom();
    if (footEl) footEl.textContent = T('medals', { n: totalMedals() });
    var tg = q('haToggle');
    if (tg) tg.textContent = userOff ? T('enable') : T('disable');

    if (!bodyEl) return;
    if (userOff) {
      bodyEl.innerHTML = '<div class="ha-none">' + esc(T('off')) + '</div>';
      return;
    }
    if (!game) {
      bodyEl.innerHTML = '<div class="ha-none">' + esc(T('empty')) + '</div>';
      return;
    }

    var live = game.settled ? game.done : {};
    var out = '<div class="ha-hint">' + esc(T('hint')) + '</div>';
    game.ids.forEach(function (id) {
      var c = byId(id);
      if (!c) return;
      var ok = !!live[id];
      out += '<div class="ha-row ' + (ok ? 'is-done' : '') + '">' +
        '<i class="ha-mark">' + (ok ? '✓' : '○') + '</i>' +
        '<span>' + esc((c.label && c.label[LG]) || (c.label && c.label.es) || id) + '</span></div>';
    });
    if (game.settled) {
      var n = 0;
      game.ids.forEach(function (id) { if (game.done[id]) n++; });
      out += '<div class="ha-sum ' + (game.won ? 'is-win' : 'is-lose') + '">' +
        esc(game.won ? T('victory', { n: n }) : T('defeat')) + '</div>';
    }
    bodyEl.innerHTML = out;
  }

  function open(on) {
    ensureDom();
    if (inSide()) { panel.classList.add('is-open'); render(); return; }
    panel.classList.toggle('is-open', !!on);
    if (on) {
      try { if (window.WAR && typeof window.WAR.hide === 'function') window.WAR.hide(); } catch (e) {}
      render();
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () {
        if (game && !game.settled) open(false);
      }, OPEN_MS);
    }
  }

  /* ---------- enganches ---------- */

  function hook() {
    var tries = 0;
    (function step() {
      if (typeof window.startGame === 'function' && !window.__haStart) {
        var b = window.startGame;
        window.startGame = function () {
          if (!userOff) reset();
          else game = null;
          return b.apply(this, arguments);
        };
        window.__haStart = true;
      }
      if (typeof window.endGame === 'function' && !window.__haEnd) {
        var e = window.endGame;
        window.endGame = function (winner) {
          var r = e.apply(this, arguments);
          try { settle(winner); } catch (err) {}
          return r;
        };
        window.__haEnd = true;
      }
      if ((!window.__haStart || !window.__haEnd) && tries++ < 40) setTimeout(step, 400);
    })();
  }

  function guessWinner() {
    var s = g();
    if (!s || !s.you || !s.ai) return null;
    if (s.you.life > 0 && s.ai.life <= 0) return 'you';
    if (s.you.life <= 0) return 'ai';
    return null;
  }

  function tick() {
    var s = g();
    var live = !!(s && s.you && s.ai && s.seats && s.seats.length <= 2 && !s.over &&
      !s.auto && !window.__simFast);

    if (tab) tab.classList.toggle('is-shown', live || !!(game && game.settled));
    if (tab) tab.classList.toggle('is-off', userOff);

    if (live && game && !game.started && !userOff) {
      game.started = true;
      render();
      open(true);
    }

    /* el fin de partida puede llegar sin pasar por window.endGame */
    if (s && s.over && game && !game.settled) {
      var w = guessWinner();
      if (w) settle(w);
    }

    /* partida nueva sin startGame (recarga del guardado) */
    if (live && !game && !userOff) reset();

    if (panel && (inSide() || panel.classList.contains('is-open')) && !userOff) render();

    if (tab && game) {
      var n = 0;
      game.ids.forEach(function (id) { if (game.done[id]) n++; });
      if (countEl) countEl.textContent = n + '/3';
    }
  }

  document.addEventListener('langchange', function () {
    readLang();
    if (panel) {
      panel.setAttribute('aria-label', T('title'));
      var ti = panel.querySelector('.ha-title'); if (ti) ti.textContent = '🏅 ' + T('title');
      var cl = panel.querySelector('.ha-close'); if (cl) cl.setAttribute('aria-label', T('close'));
    }
    render();
  });

  function boot() {
    if (!document.body) { setTimeout(boot, 200); return; }
    hook();
    setInterval(tick, POLL_MS);
    render();
    try { window.RETOS = { version: VERSION, pool: POOL.map(function (c) { return c.id; }), open: open, medals: readMedals }; } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
