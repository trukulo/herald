/* Herald · pantalla de juego:
     · resumen del turno de la IA (qué hizo mientras no jugabas)
     · registro con iconos y colores por tipo de evento
     · pantalla de fin de partida con resumen
     · modo compacto (botón + automático en pantallas bajas)
   Todo se engancha por encima del juego sin tocar su lógica. Los observadores solo cambian
   atributos o nodos propios, nunca los que observan (sin bucles). */
(function () {
  'use strict';
  function LG() { var l = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2); return (['es','en','fr'].indexOf(l) >= 0) ? l : 'es'; }
  var TX = {
    es: { ai: 'Turno de la IA', more: '+{n} más', close: 'Cerrar', stats: 'Resumen de la partida', turns: 'Turnos', time: 'Duración', life: 'Vida final',
      creatures: 'Criaturas en juego', gy: 'Cementerio', lib: 'Biblioteca', cmd: 'Heraldo lanzado', you: 'Tú', them: 'IA', poison: 'Veneno', compactOn: 'Modo compacto', compactOff: 'Modo normal', compactTip: 'Cartas más pequeñas para pantallas bajas' },
    en: { ai: 'AI turn', more: '+{n} more', close: 'Close', stats: 'Game summary', turns: 'Turns', time: 'Duration', life: 'Final life',
      creatures: 'Creatures in play', gy: 'Graveyard', lib: 'Library', cmd: 'Herald cast', you: 'You', them: 'AI', poison: 'Poison', compactOn: 'Compact mode', compactOff: 'Normal mode', compactTip: 'Smaller cards for short screens' },
    fr: { ai: 'Tour de l’IA', more: '+{n} de plus', close: 'Fermer', stats: 'Résumé de la partie', turns: 'Tours', time: 'Durée', life: 'Vie finale',
      creatures: 'Créatures en jeu', gy: 'Cimetière', lib: 'Bibliothèque', cmd: 'Héraut lancé', you: 'Vous', them: 'IA', poison: 'Poison', compactOn: 'Mode compact', compactOff: 'Mode normal', compactTip: 'Cartes plus petites pour écrans bas' }
  };
  function T() { return TX[LG()]; }
  function $(id) { return document.getElementById(id); }
  function ok() { return typeof G !== 'undefined' && G && G.you && G.ai; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- 1 · resumen del turno de la IA ---------- */
  var aiLines = [];
  function hookLog() {
    if (typeof logLine !== 'function' || logLine.__hpGame) return;
    var base = logLine;
    logLine = function (txt, cls) {
      try {
        if (ok()) {
          if (!G.log || G.log.length === 0) { G.hpStart = Date.now(); aiLines = []; }
          if (G.turn === 'ai' && txt && cls !== 'sys') aiLines.push(String(txt));
        }
      } catch (e) {}
      return base.apply(this, arguments);
    };
    logLine.__hpGame = true;
  }
  function hostEl() { return $('jAiTurn'); }
  function clearSummary() {
    var h = hostEl(); if (h) h.innerHTML = '—';
    var old = $('hpAiSum'); if (old && old.parentNode === document.body) old.remove();
  }
  function paintHeader() {
    var h = document.querySelector('#jAiTurnPanel > b'); if (h) h.textContent = T().ai;
  }
  function showSummary(lines) {
    var tb = $('jTable');
    if (!tb || !tb.offsetParent || !lines.length || (ok() && G.auto)) return;
    var uniq = [];
    lines.forEach(function (l) { if (uniq[uniq.length - 1] !== l) uniq.push(l); });
    var shown = uniq.slice(0, 8), extra = uniq.length - shown.length;
    var list = shown.map(function (l) { return '<li data-k="' + kind(l) + '">' + esc(l) + '</li>'; }).join('') +
      (extra > 0 ? '<li class="more">' + T().more.replace('{n}', extra) + '</li>' : '');
    var host = hostEl();
    if (host) {
      /* dentro del panel lateral: sin ventana flotante ni cierre automático */
      host.innerHTML = '<div id="hpAiSum" class="in-side" role="status" aria-live="polite">' +
        '<button type="button" class="hs-x" aria-label="' + esc(T().close) + '">✕</button><ul>' + list + '</ul></div>';
      var x = host.querySelector('.hs-x'); if (x) x.addEventListener('click', clearSummary);
      return;
    }
    var old = $('hpAiSum'); if (old) old.remove();
    var box = document.createElement('div');
    box.id = 'hpAiSum'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
    box.innerHTML = '<div class="hs-h"><b>' + T().ai + '</b><button type="button" aria-label="' + T().close + '">✕</button></div><ul>' + list + '</ul>';
    document.body.appendChild(box);
    var gone = function () { if (box.parentNode) box.remove(); };
    box.querySelector('button').addEventListener('click', gone);
    setTimeout(gone, 14000);
  }
  var untapWrapped = false;
  function hookUntap() {
    if (untapWrapped || typeof untapAll !== 'function' || untapAll.__hpGame) return;
    var base = untapAll;
    untapAll = function (P) {
      try {
        if (ok() && P === G.you) {
          if (aiLines.length) { var l = aiLines; aiLines = []; setTimeout(function () { showSummary(l); }, 350); }
          else clearSummary();
        }
      } catch (e) {}
      return base.apply(this, arguments);
    };
    untapAll.__hpGame = true; untapWrapped = true;
  }

  /* ---------- 2 · registro con iconos y colores ---------- */
  function kind(txt) {
    var s = String(txt).toLowerCase();
    if (/muere|mueren|destru|\bdies?\b|destroyed|meurt|meurent|détruit|sacrific/.test(s)) return 'die';
    if (/\bgana[sn]?\s+\d+|recupera|\bgains?\s+\d+|gagnes?\s+\d+/.test(s)) return 'heal';
    if (/\broba|\bdraws?\b|pioche/.test(s)) return 'draw';
    if (/tierra|\bland\b|terrain/.test(s)) return 'land';
    if (/ataca|attack|attaque/.test(s)) return 'atk';
    if (/bloquea|\bblock|bloque/.test(s)) return 'blk';
    if (/daño|damage|dégâts|pierde|\bloses?\b|\bperd/.test(s)) return 'dmg';
    if (/lanza|juega|\bcasts?\b|\bplays?\b|joue|lance|invoca|convoca/.test(s)) return 'cast';
    if (/^\s*(turno|turn|tour)\b/.test(s)) return 'turn';
    return '';
  }
  function decorate() {
    var box = $('jLog'); if (!box) return;
    Array.prototype.forEach.call(box.children, function (d) {
      if (d.dataset.k !== undefined) return;
      d.dataset.k = kind(d.textContent);
    });
  }
  function watchLog() {
    var box = $('jLog');
    if (!box || box.dataset.hpWatch) return;
    box.dataset.hpWatch = '1';
    new MutationObserver(decorate).observe(box, { childList: true });
    box.setAttribute('role', 'log'); box.setAttribute('aria-live', 'off');
    decorate();
  }

  /* ---------- 3 · fin de partida ---------- */
  function row(label, a, b) { return '<tr><th>' + label + '</th><td>' + a + '</td><td>' + b + '</td></tr>'; }
  function fmtTime(ms) { var s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }
  function creaturesIn(P) { try { return (P.bf || []).filter(function (x) { return isCreature(x); }).length; } catch (e) { return 0; } }
  function paintEnd(winner) {
    var dlg = document.querySelector('#jOver .dialog');
    if (!dlg || !ok()) return;
    var t = $('jOverT'); if (t) { t.classList.remove('win', 'lose'); t.classList.add(winner === 'you' ? 'win' : 'lose'); }
    var old = dlg.querySelector('.hp-stats'); if (old) old.remove();
    var y = G.you, a = G.ai, tx = T();
    var html = '<div class="hp-stats"><h4>' + tx.stats + '</h4><table><thead><tr><th></th><th>' + tx.you + '</th><th>' + tx.them + '</th></tr></thead><tbody>' +
      row(tx.life, y.life, a.life) +
      row(tx.creatures, creaturesIn(y), creaturesIn(a)) +
      row(tx.gy, (y.gy || []).length, (a.gy || []).length) +
      row(tx.lib, (y.lib || []).length, (a.lib || []).length) +
      row(tx.cmd, y.cmdCount || 0, a.cmdCount || 0) +
      ((y.poison || a.poison) ? row(tx.poison, y.poison || 0, a.poison || 0) : '') +
      '</tbody></table><p>' + tx.turns + ': <b>' + (G.turnNo || 1) + '</b>' + (G.hpStart ? ' · ' + tx.time + ': <b>' + fmtTime(Date.now() - G.hpStart) + '</b>' : '') + '</p></div>';
    var rowEl = dlg.querySelector('.row');
    if (rowEl) rowEl.insertAdjacentHTML('beforebegin', html); else dlg.insertAdjacentHTML('beforeend', html);
  }
  var endWrapped = false;
  function hookEnd() {
    if (endWrapped || typeof endGame !== 'function' || endGame.__hpGame) return;
    var base = endGame;
    endGame = function (winner) {
      var was = ok() && G.over;
      var r = base.apply(this, arguments);
      try { if (!was) paintEnd(winner); } catch (e) {}
      return r;
    };
    endGame.__hpGame = true; endWrapped = true;
  }

  /* ---------- 4 · modo compacto ---------- */
  var KEY = 'herald_compact';
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function autoCompact() { return matchMedia('(max-height:760px)').matches || matchMedia('(max-width:760px)').matches; }
  function isOn() { var v = stored(); return v === '1' ? true : v === '0' ? false : autoCompact(); }
  function applyCompact() {
    document.documentElement.classList.toggle('hp-compact', isOn());
    var b = $('hpCompactBtn'); if (b) { b.setAttribute('aria-pressed', isOn() ? 'true' : 'false'); b.textContent = isOn() ? '▣ ' + T().compactOff : '▢ ' + T().compactOn; }
  }
  function compactButton() {
    if ($('hpCompactBtn')) return;
    var b = document.createElement('button');
    b.id = 'hpCompactBtn'; b.type = 'button'; b.title = T().compactTip;
    b.addEventListener('click', function () { try { localStorage.setItem(KEY, isOn() ? '0' : '1'); } catch (e) {} applyCompact(); });
    document.body.appendChild(b);
    applyCompact();
  }

  function boot() { hookLog(); hookUntap(); hookEnd(); watchLog(); compactButton(); paintHeader(); }
  boot();
  document.addEventListener('langchange', function () {
    paintHeader();
    applyCompact();
    var b = $('hpCompactBtn'); if (b) b.title = T().compactTip;
  });
  /* ai_upgrade.js y otras capas reasignan funciones poco después de cargar: se reengancha por encima */
  setTimeout(function () { untapWrapped = false; endWrapped = false; boot(); }, 700);
  window.addEventListener('load', function () { setTimeout(watchLog, 300); });
  window.__heraldGame = { kind: kind, showSummary: showSummary, paintEnd: paintEnd, isCompact: isOn };
})();
