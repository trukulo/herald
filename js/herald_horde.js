/* ============================================================
   Modo Horda (HERALDO)
   ------------------------------------------------------------
   Inspirado en «Horde Magic»: la horda no tiene jugador, juega
   sola y su biblioteca es su vida. Adaptado al mazo de 40 cartas
   de Heraldo:

     · Tú juegas tu mazo de 40 con heraldo y 20 vidas.
     · La horda tiene un cubo de 40 cartas (24 criaturas y 16
       hechizos simples) y no tiene mano ni maná.
     · En su turno revela una oleada (1-4 cartas según el nivel):
       las criaturas entran al campo y los hechizos se resuelven.
     · Sus criaturas tienen prisa, atacan cada turno y no bloquean.
     · El daño que recibe la horda se convierte en cartas mills
       (40 de «vida» = 40 cartas de biblioteca).
     · Ganas cuando su biblioteca se queda vacía (40 de daño).
     · 10 cubos = 10 niveles. Se pueden repetir; se guarda el
       nivel más alto superado.

   No cambia reglas del motor: usa sus cartas, su combate y sus
   bloqueos. Si este archivo no se carga, el juego sigue igual.
   ============================================================ */
(function () {
  'use strict';
  if (window.__heraldHorde) return;
  window.__heraldHorde = true;

  var VERSION = '20261212z';
  var KEY = 'herald_horde_v1';
  var LIFE = 40;

  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';

  var TX = {
    es: {
      title: 'Modo horda', sub: '10 cubos · 10 niveles. La horda juega sola.',
      play: 'Jugar nivel {n}', again: 'Repetir nivel {n}', level: 'Nivel {n}',
      best: 'Mejor nivel superado: {n}', none: 'Todavía sin niveles superados.',
      loading: 'Preparando la horda…', error: 'No se pudo empezar: {e}', noCubes: 'faltan los cubos', noStart: 'la partida no arrancó',
      pickDeck: 'Elige tu mazo en «Preparar partida» (colección, dos colores o uno de tus mazos) y pulsa Jugar. La horda espera.',
      start: 'La horda despierta. Nivel {n} de 10.',
      wave: 'La horda revela {n} carta(s).', setup: 'La horda se prepara. Te quedan {n} turno(s).',
      win: '¡Has vaciado la horda! Nivel {n} superado.', saved: 'Guardado: nivel {n}.',
      emptyDeck: 'La horda no tiene cartas: remata sus {n} criatura(s) para ganar.',
      card: 'Horda: {c}.', unit: 'La horda crea {n} ficha(s) {p}/{t}.',
      burn: 'La horda te hace {n} de daño.', drain: 'La horda te drena {n} vida.',
      pump: 'La horda se crece: +{p}/+{t}.', mill: 'Daño a la horda: {n} carta(s) a la tumba.',
      attack: 'La horda ataca con {n} criatura(s).', empty: 'La horda no tiene cartas: la has vaciado.',
      off: 'Modo horda', turnsCap: 'turnos',
      turnsTip: 'Turnos que le faltan a la horda para vaciar su biblioteca: sale una oleada de {w} carta(s) por turno y aquí ves las que quedan. Ganas cuando su biblioteca y su campo estén vacíos.',
      helpTitle: 'Cómo funciona y cómo se gana',
      help5: 'Tu mazo: al pulsar un nivel se abre «Preparar partida». Ahí eliges colección y dos colores (a mano o al azar), o uno de tus mazos de 40. «Jugar» monta la horda contra ese mazo.',
      help1: 'La horda no tiene mano, ni maná, ni vidas: juega sola. Cada turno revela una oleada (1 a 3 cartas).',
      help2: 'Sus criaturas tienen prisa, atacan cada turno y nunca bloquean. Los hechizos del cubo te hacen daño, te drenan, crean fichas o la hacen más grande.',
      help3: 'Todo el daño que recibe pasa cartas de su biblioteca a la tumba: le hacen falta 40 de daño para quedarse sin cartas. El número junto a la horda son los turnos que le quedan.',
      help4: 'Ganas cuando su biblioteca y su campo están vacíos: 40 de daño para vaciar el mazo y luego elimina las criaturas que le queden. Si te quedas sin vidas antes, pierdes.',
      startLog: 'La horda tiene 40 cartas: revela {w} por turno. Vacía su mazo con 40 de daño y elimina sus criaturas para ganar.'
    },
    en: {
      title: 'Horde mode', sub: '10 cubes · 10 levels. The horde plays itself.',
      play: 'Play level {n}', again: 'Replay level {n}', level: 'Level {n}',
      best: 'Best level cleared: {n}', none: 'No levels cleared yet.',
      loading: 'Setting up the horde…', error: 'Could not start: {e}', noCubes: 'missing cubes', noStart: 'the game did not start',
      pickDeck: 'Pick your deck in «Prepare match» (a collection, two colors or one of your decks) and press Play. The horde is waiting.',
      start: 'The horde wakes. Level {n} of 10.',
      wave: 'The horde reveals {n} card(s).', setup: 'The horde prepares. {n} turn(s) left for you.',
      win: 'You emptied the horde! Level {n} cleared.', saved: 'Saved: level {n}.',
      emptyDeck: 'The horde has no cards left: finish off its {n} creature(s) to win.',
      card: 'Horde: {c}.', unit: 'The horde creates {n} token(s) {p}/{t}.',
      burn: 'The horde deals {n} damage to you.', drain: 'The horde drains {n} life from you.',
      pump: 'The horde grows: +{p}/+{t}.', mill: 'Damage to the horde: {n} card(s) milled.',
      attack: 'The horde attacks with {n} creature(s).', empty: 'The horde has no cards left: you emptied it.',
      off: 'Horde mode', turnsCap: 'turns',
      turnsTip: 'Turns until the horde empties its library: it reveals a wave of {w} card(s) per turn and this is how many are left. You win when its library and its board are empty.',
      helpTitle: 'How it works and how you win',
      help5: 'Your deck: picking a level opens «Prepare match». There you choose a collection and two colors (by hand or at random), or one of your 40-card decks. «Play» puts the horde against that deck.',
      help1: 'The horde has no hand, no mana and no life: it plays itself. Each turn it reveals a wave (1 to 3 cards).',
      help2: 'Its creatures have haste, attack every turn and never block. The cube spells burn you, drain you, make tokens or pump the horde.',
      help3: 'All damage it takes mills cards from its library: it needs 40 damage to run out of cards. The number next to the horde is the turns it has left.',
      help4: 'You win when its library and its board are empty: 40 damage to empty the deck, then remove the creatures it has left. If you run out of life first, you lose.',
      startLog: 'The horde has 40 cards: it reveals {w} per turn. Empty its deck with 40 damage and remove its creatures to win.'
    },
    fr: {
      title: 'Mode horde', sub: '10 cubes · 10 niveaux. La horde joue seule.',
      play: 'Jouer niveau {n}', again: 'Rejouer niveau {n}', level: 'Niveau {n}',
      best: 'Meilleur niveau réussi : {n}', none: 'Aucun niveau réussi.',
      loading: 'Préparation de la horde…', error: 'Impossible de commencer : {e}', noCubes: 'cubes manquants', noStart: 'la partie n’a pas démarré',
      pickDeck: 'Choisis ton deck dans « Préparer la partie » (collection, deux couleurs ou un de tes decks) et appuie sur Jouer. La horde attend.',
      start: 'La horde se réveille. Niveau {n} sur 10.',
      wave: 'La horde révèle {n} carte(s).', setup: 'La horde se prépare. Il te reste {n} tour(s).',
      win: 'Tu as vidé la horde ! Niveau {n} réussi.', saved: 'Enregistré : niveau {n}.',
      emptyDeck: 'La horde n’a plus de cartes : achève ses {n} créature(s) pour gagner.',
      card: 'Horde : {c}.', unit: 'La horde crée {n} jeton(s) {p}/{t}.',
      burn: 'La horde te fait {n} dégâts.', drain: 'La horde te draine {n} points de vie.',
      pump: 'La horde grandit : +{p}/+{t}.', mill: 'Dégâts à la horde : {n} carte(s) défaussée(s).',
      attack: 'La horde attaque avec {n} créature(s).', empty: 'La horde n’a plus de cartes : tu l’as vidée.',
      off: 'Mode horde', turnsCap: 'tours',
      turnsTip: 'Tours qu’il reste à la horde pour vider sa bibliothèque : elle révèle une vague de {w} carte(s) par tour et voici celles qui restent. Tu gagnes quand sa bibliothèque et son champ sont vides.',
      helpTitle: 'Comment ça marche et comment gagner',
      help5: 'Ton deck : choisir un niveau ouvre « Préparer la partie ». Là tu choisis une collection et deux couleurs (à la main ou au hasard), ou un de tes decks de 40. « Jouer » monte la horde contre ce deck.',
      help1: 'La horde n’a ni main, ni mana, ni points de vie : elle joue seule. Chaque tour elle révèle une vague (1 à 3 cartes).',
      help2: 'Ses créatures ont la célérité, attaquent chaque tour et ne bloquent jamais. Les sorts du cube te brûlent, te drainent, créent des jetons ou la font grossir.',
      help3: 'Tous les dégâts qu’elle reçoit défaussent des cartes de sa bibliothèque : il faut 40 dégâts pour la vider. Le nombre à côté de la horde est le nombre de tours qu’il lui reste.',
      help4: 'Tu gagnes quand sa bibliothèque et son champ sont vides : 40 dégâts pour vider le deck, puis élimine les créatures qui restent. Si tu n’as plus de points de vie avant, tu perds.',
      startLog: 'La horde a 40 cartes : elle en révèle {w} par tour. Vide son deck avec 40 dégâts et élimine ses créatures pour gagner.'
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
  function g() { try { return (typeof G !== 'undefined' && G) ? G : null; } catch (e) { return null; } }
  function log(s, who) { try { logLine(s, who || 'sys'); } catch (e) {} }
  function paint() { try { renderBoard(); } catch (e) {} try { hud(); } catch (e) {} }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, typeof window.__aiPace === 'function' ? window.__aiPace(ms) : ms); }); }

  /* ---------- progreso ---------- */
  function read() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    d.best = Math.max(0, Math.min(10, Number(d.best) || 0));
    d.last = Math.max(1, Math.min(10, Number(d.last) || 1));
    return d;
  }
  function write(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }

  /* ---------- panel ---------- */
  var panel = null;

  function buildPanel() {
    if (panel && panel.isConnected) return panel;
    var host = document.getElementById('jugar');
    if (!host) return null;
    panel = document.createElement('section');
    panel.id = 'jHorde';
    panel.className = 'horde-box';
    host.appendChild(panel);
    render();
    return panel;
  }

  function render() {
    if (!panel) return;
    var d = read();
    var html = '<div class="horde-head"><b>🜏 ' + esc(T('title')) + '</b>' +
      '<span>' + esc(T('sub')) + '</span></div>';
    html += '<div class="horde-levels">';    for (var i = 1; i <= 10; i++) {
      html += '<button type="button" class="horde-lv" data-lv="' + i + '">' +
        '<small>' + esc(T('level', { n: i })) + '</small><b>' + i + '</b>' +
        (d.best >= i ? '<i>✓</i>' : '') + '</button>';
    }
    html += '</div>';
    html += '<details class="horde-help" open><summary>' + esc(T('helpTitle')) + '</summary>' +
      '<p>' + esc(T('help1')) + '</p>' +
      '<p>' + esc(T('help2')) + '</p>' +
      '<p>' + esc(T('help3')) + '</p>' +
      '<p>' + esc(T('help4')) + '</p>' +
      '<p>' + esc(T('help5')) + '</p></details>';
    html += '<div class="horde-foot">' +
      '<span>' + esc(d.best ? T('best', { n: d.best }) : T('none')) + '</span>' +
      '<span class="horde-msg" id="hordeMsg"></span></div>';
    panel.innerHTML = html;
    panel.querySelectorAll('.horde-lv').forEach(function (b) {
      b.addEventListener('click', function () { start(Number(b.dataset.lv)); });
    });
  }

  /* la mesa usa clases globales (body/main.playing) con reglas que ocultan
     secciones; el panel manda con estilo propio importante */
  function showPanel(v) {
    if (!panel) return;
    if (v) panel.style.setProperty('display', 'block', 'important');
    else panel.style.setProperty('display', 'none', 'important');
  }

  function msg(s) {
    var el = document.getElementById('hordeMsg');
    if (el) el.textContent = s || '';
  }

  /* ---------- arranque ---------- */
  var starting = false;
  var waiting = null;    /* nivel y cubo esperando a que el jugador elija mazo */
  var cancelWired = false;
  var lastDeck = null;   /* último mazo elegido en «Preparar partida» */

  function cancelPending() {
    waiting = null;
    starting = false;
    msg('');
  }

  function start(level, reuse) {
    if (starting) return;
    var d = read();
    d.last = level;
    write(d);
    var cube = window.HORDE_CUBES && window.HORDE_CUBES[level - 1];
    if (!cube) { msg(T('error', { e: T('noCubes') })); return; }
    starting = true;
    msg(T('loading'));
    var fake = { name: 'La Horda', cards: new Array(40).fill('Plains'), captain: null, basicArtLang: 'en' };
    waiting = { level: level, cube: cube };
    /* «Repetir nivel» reusa el mazo de la partida anterior */
    if (reuse && lastDeck) {
      try { startGame(lastDeck, fake, 'duel'); }
      catch (e) { starting = false; msg(T('error', { e: (e && e.message) || e })); return; }
      waitForGame(level, cube);
      return;
    }
    /* el jugador elige mazo: la pantalla de preparación del juego (colección,
       dos colores o uno de sus mazos de 40) y luego «Jugar» */
    var jb = document.getElementById('jStart');
    if (jb && window.__capSetup) {
      msg(T('pickDeck'));
      /* la ventana de preparación se construye al abrirla: los avisos de
         «cancelar» van al documento y solo actúan mientras se espera */
      if (!cancelWired) {
        cancelWired = true;
        document.addEventListener('click', function (e) {
          var t = e.target;
          if (waiting && t && t.id === 'cpsBack1') setTimeout(cancelPending, 0);
        }, true);
        document.addEventListener('keydown', function (e) {
          if (!waiting || e.key !== 'Escape') return;
          var o = document.getElementById('cpsOver');
          if (o && o.classList.contains('on')) setTimeout(cancelPending, 0);
        }, true);
      }
      jb.click();
      waitForGame(level, cube);
      return;
    }
    /* sin pantalla de preparación: el mazo del día */
    var h = window.__heraldDaily;
    if (!h) { starting = false; msg(T('error', { e: T('noCubes') })); return; }
    h.dayData(h.today()).then(function (day) {
      if (!day || !day.mine) throw new Error('no hay mazo del día');
      startGame(day.mine, fake, 'duel');
      waitForGame(level, cube);
    }).catch(function (e) {
      starting = false;
      msg(T('error', { e: (e && e.message) || e }));
    });
  }

  function waitForGame(level, cube) {
    var tries = 0;
    (function step() {
      /* el jugador canceló la elección de mazo: no hay nada que esperar */
      if (!starting && !waiting) return;
      var s = g();
      var mull = document.getElementById('jMullKeep');
      var inMull = !!(mull && mull.offsetParent);
      if (s && s.you && s.ai && s.seats && s.seats.length >= 2 && !s.over && !inMull) {
        if (!s.ai.horde) {
          setup(s, level, cube);
          starting = false;
        } else if (s.hordeLevel === level) {
          starting = false;
        }
        return;
      }
      if (tries++ > 1200) { starting = false; msg(T('error', { e: T('noStart') })); return; }
      setTimeout(step, 250);
    })();
  }

  function setup(s, level, cube) {
    var H = s.ai;
    H.horde = true;
    H.name = 'La Horda';
    H.life = LIFE;
    H.hand = [];
    H.bf = [];
    H.gy = [];
    H.lib = cube.cards.slice();
    H.deck = { cards: [], captain: null };
    s.horde = true;
    s.hordeLevel = level;
    s.hordeCube = cube;
    s.hordeSetup = cube.setup;
    s.hordeGrace = Date.now() + 3000;
    s.hordeLastLife = LIFE;
    s._hordeMillSeen = 0;
    s._hordeLeft = 0;
    log(T('start', { n: level }), 'sys');
    log(T('startLog', { w: cube.wave || 1 }), 'sys');
    showPanel(false);
    try { renderBoard(); } catch (e) {}
    startMillWatch();
    render();
  }

  /* ---------- contador de turnos de la horda ----------
     El número de vidas de la IA no significa nada aquí (su vida son sus
     cartas). En su sitio se enseña cuántos turnos le faltan para vaciar la
     biblioteca: cartas que quedan / cartas por oleada. */
  function hordeTurns(H, cube) {
    var wave = Math.max(1, (cube && cube.wave) || 1);
    return Math.ceil(((H && H.lib && H.lib.length) || 0) / wave);
  }

  function clearHud() {
    var mine = document.getElementById('jHordeHud');
    if (mine && mine.remove) mine.remove();
    var ctl = document.getElementById('jLifeAi');
    if (ctl && ctl.parentElement) ctl.parentElement.style.display = '';
  }

  function hud() {
    var s = g();
    if (!s || !s.horde || !s.ai || s.over) { clearHud(); return; }
    var ctlEl = document.getElementById('jLifeAi');
    if (!ctlEl) return;
    /* las vidas de la IA no existen aquí: se ocultan y en su sitio va el
       contador de turnos que le quedan a la horda */
    var ctl = ctlEl.parentElement;
    var host = ctl && ctl.parentElement;
    if (!ctl || !host) return;
    var H = s.ai, cube = s.hordeCube || {};
    var turns = hordeTurns(H, cube);
    var crea = (H.bf || []).filter(function (x) { return x && x.card && x.card.creature; }).length;
    var mine = document.getElementById('jHordeHud');
    if (!mine) {
      mine = document.createElement('span');
      mine.id = 'jHordeHud';
      mine.className = 'horde-hud';
      host.insertBefore(mine, ctl);
    }
    try { ctl.style.display = 'none'; } catch (e) {}
    var txt = turns + ' ' + T('turnsCap');
    if (mine.textContent !== txt) mine.textContent = txt;
    mine.title = T('turnsTip', { w: Math.max(1, cube.wave || 1) });
    mine.setAttribute('aria-label', txt + ' · ' + crea + ' ' + (LG === 'en' ? 'on board' : LG === 'fr' ? 'sur le champ' : 'en el campo'));
  }

  /* ---------- daño = mill ---------- */
  var millTimer = 0;
  function startMillWatch() {
    clearInterval(millTimer);
    millTimer = setInterval(function () {
      var s = g();
      if (!s || !s.horde || !s.ai || s.over) return;
      hud();
      var H = s.ai;
      /* con la biblioteca vacía, matar su última criatura también gana */
      if (!H.lib.length && checkWin()) return;
      if (H.life < LIFE) {
        var d = LIFE - H.life;
        H.life = LIFE;
        /* el arranque del motor vuelve a poner la vida de la IA en 20: eso
           no es daño, no debe moler cartas */
        if (Date.now() < (s.hordeGrace || 0)) return;
        mill(H, d);
        paint();
        checkWin();
      }
    }, 350);
  }

  function mill(H, n) {
    var moved = 0;
    for (var i = 0; i < n && H.lib.length; i++) { H.gy.push(H.lib.shift()); moved++; }
    if (moved) log(T('mill', { n: moved }), 'sys');
    return moved;
  }

  function hordeCreatures(H) {
    return (H.bf || []).filter(function (x) { return x && x.card && x.card.creature; });
  }

  function checkWin() {
    var s = g();
    if (!s || s.over || !s.horde) return false;
    var H = s.ai;
    /* ganas cuando la horda se queda sin biblioteca (40 de daño) Y sin
       criaturas: si le quedan, hay que rematarlas primero */
    if (!H.lib.length) {
      var left = hordeCreatures(H).length;
      if (left) {
        /* aviso una sola vez por número de criaturas que quedan */
        if (s._hordeLeft !== left) {
          s._hordeLeft = left;
          log(T('emptyDeck', { n: left }), 'sys');
        }
        return false;
      }
      var d = read();
      if (s.hordeLevel > d.best) { d.best = s.hordeLevel; write(d); log(T('saved', { n: s.hordeLevel }), 'sys'); }
      log(T('win', { n: s.hordeLevel }), 'sys');
      try { endGame('you'); } catch (e) {}
      return true;
    }
    return false;
  }

  /* ---------- cubo ---------- */
  function newPerm(s, c) {
    var id = 100000 + (s._hordeId = (s._hordeId || 0) + 1);
    return {
      id: id, card: {
        name: c.n, type: c.ty || 'Creature', creature: c.p != null,
        pow: c.p || 0, tou: c.t || 0, kw: (c.k || []).slice(), colors: [],
        oracle: '', img: c.i || ''
      },
      /* el motor lee P/T del permanente, no de la carta */
      pow: c.p || 0, tou: c.t || 0, a: 0, b: 0, ctr: 0, mctr: 0,
      tapped: false, summoning: false, dmg: 0
    };
  }

  function wave(s, H, cube) {
    var n = Math.max(1, cube.wave || 1);
    var revealed = 0;
    for (var i = 0; i < n && H.lib.length; i++) {
      var c = H.lib.shift();
      H.gy.push(c);
      revealed++;
      if (c.e) {
        if (c.e.k === 'burn' || c.e.k === 'drain') {
          s.you.life -= c.e.n;
          log(c.e.k === 'burn' ? T('burn', { n: c.e.n }) : T('drain', { n: c.e.n }), 'ai');
        } else if (c.e.k === 'tokens') {
          for (var k = 0; k < (c.e.n || 1); k++) {
            H.bf.push(newPerm(s, { n: 'Ficha de la horda', ty: 'Token Creature', p: 1, t: 1 }));
          }
          log(T('unit', { n: c.e.n || 1, p: 1, t: 1 }), 'ai');
        } else if (c.e.k === 'pump') {
          (H.bf || []).forEach(function (x) {
            if (!x.card || !x.card.creature) return;
            x.pow = (x.pow || 0) + (c.e.p || 0);
            x.tou = (x.tou || 0) + (c.e.t || 0);
          });
          log(T('pump', { p: c.e.p || 0, t: c.e.t || 0 }), 'ai');
        }
      } else {
        var perm = newPerm(s, c);
        if (cube.pump && (cube.pump[0] || cube.pump[1])) {
          perm.pow += cube.pump[0];
          perm.tou += cube.pump[1];
        }
        H.bf.push(perm);
      }
    }
    if (revealed) log(T('wave', { n: revealed }), 'ai');
    try { if (typeof checkLife === 'function') checkLife(); } catch (e) {}
    paint();
    return revealed;
  }

  /* ---------- turno de la horda ---------- */
  async function hordeTurn(H) {
    var s = g();
    if (!s || s.over || !s.horde) return;
    var cube = s.hordeCube || { wave: 1, pump: [0, 0] };
    s.hordeTurn = (s.hordeTurn || 0) + 1;

    if (s.you.life <= 0) { try { checkLife(); } catch (e) {} return; }

    s.turn = 'ai';
    s.phase = 'combat';
    /* el motor deja el turno en el asiento de la IA: al cerrar, el asiento
       activo debe volver al jugador o su siguiente «fin de turno» lo salta */
    s.hordeActiveBefore = s.active;
    s.active = Math.max(0, s.seats.indexOf(s.you));
    try { jBanner(T('title'), T('level', { n: s.hordeLevel })); } catch (e) {}
    try { untapAll(H); } catch (e) {
      (H.bf || []).forEach(function (x) { x.tapped = false; });
    }
    (H.bf || []).forEach(function (x) { x.summoning = false; x.tapped = false; });
    paint();
    await sleep(500);

    if (s.hordeSetup > 0) {
      s.hordeSetup--;
      log(T('setup', { n: s.hordeSetup }), 'sys');
      paint();
      await sleep(500);
      finishHordeTurn();
      return;
    }

    wave(s, H, cube);
    await sleep(700);
    if (s.over) return;
    checkWin();
    if (s.over) return;

    var atk = (H.bf || []).filter(function (x) {
      return x && x.card && x.card.creature && !x.tapped && (x.pow || 0) > 0;
    });
    if (atk.length) {
      log(T('attack', { n: atk.length }), 'ai');
      paint();
      await sleep(400);
      var canBlock = (s.you.bf || []).some(function (x) {
        return x && x.card && x.card.creature && !x.tapped;
      });
      if (canBlock && !s.auto && typeof startBlocks === 'function') {
        /* el jugador declara bloqueos; jBlockOk resuelve y cierra el turno */
        startBlocks(atk);
        return;
      }
      /* con el piloto automático encendido nadie pulsa «Aceptar bloqueos»:
         el piloto bloquea como lo hace la IA y el turno sigue */
      var blocks = {};
      if (canBlock && s.auto && typeof aiBlocks === 'function') {
        try { blocks = aiBlocks(atk, s.you, H) || {}; } catch (e) { blocks = {}; }
      }
      try { resolveCombat(H, s.you, atk, blocks); } catch (e) {}
      await sleep(500);
      paint();
      checkWin();
    }

    await sleep(300);
    finishHordeTurn();
  }

  function finishHordeTurn() {
    var s = g();
    if (!s || s.over) return;
    s.active = Math.max(0, s.seats.indexOf(s.you));
    try {
      if (typeof finishAiTurn === 'function') { finishAiTurn(); }
      else if (typeof advanceTurn === 'function') { advanceTurn(); }
    } catch (e) {}
    try { renderBoard(); } catch (e) {}
  }

  /* ---------- enganches ---------- */
  function hook() {
    var tries = 0;
    (function step() {
      if (typeof window.aiTurnForSeat === 'function' && !window.__hordeAi) {
        var base = window.aiTurnForSeat;
        window.aiTurnForSeat = function (seat) {
          var s = g();
          if (s && s.horde && s.seats && s.seats[seat] && s.seats[seat].horde) {
            return hordeTurn(s.seats[seat]);
          }
          return base.apply(this, arguments);
        };
        window.__hordeAi = true;
      }
      if (typeof window.startGame === 'function' && !window.__hordeStart) {
        var sg = window.startGame;
        window.startGame = function (a) {
          var s0 = g();
          if (waiting && s0) s0.hordePending = { level: waiting.level, cube: waiting.cube };
          var r = sg.apply(this, arguments);
          var s = g();
          if (s) {
            if (s.hordePending) {
              s.horde = false; s.hordeLevel = 0;
              /* el mazo que elige el jugador se guarda para «Repetir nivel» */
              if (a && a.cards && a.cards.length) lastDeck = a;
              waiting = null;
            }
            else { delete s.horde; delete s.hordeLevel; delete s.hordeCube; clearInterval(millTimer); clearHud(); }
            var b = document.getElementById('jHordeAgain');
            var a = document.getElementById('jOverAgain');
            if (b) b.style.display = 'none';
            if (a) a.style.display = '';
          }
          return r;
        };
        window.__hordeStart = true;
      }
      if (typeof window.endGame === 'function' && !window.__hordeEnd) {
        var e = window.endGame;
        window.endGame = function () {
          var s = g();
          var r = e.apply(this, arguments);
          if (s && s.horde) {
            clearInterval(millTimer);
            /* si la horda te mata, el turno se queda en «ai»: se devuelve al
               jugador para que la mesa no siga en modo IA al cerrar */
            if (s.over && s.turn === 'ai') s.turn = 'you';
            setTimeout(offerReplay, 450);
          } else if (s) {
            var b = document.getElementById('jHordeAgain');
            var a = document.getElementById('jOverAgain');
            if (b) b.style.display = 'none';
            if (a) a.style.display = '';
          }
          return r;
        };
        window.__hordeEnd = true;
      }
      /* el tablero repinta las vidas de la IA en cada render: el contador de
         turnos se reescribe justo después */
      if (typeof window.renderBoard === 'function' && !window.__hordeBoard) {
        var rbb = window.renderBoard;
        window.renderBoard = function () {
          var r = rbb.apply(this, arguments);
          try { hud(); } catch (e) {}
          return r;
        };
        window.__hordeBoard = true;
      }
      if ((!window.__hordeAi || !window.__hordeEnd || !window.__hordeStart || !window.__hordeBoard) && tries++ < 40) setTimeout(step, 400);
    })();
  }

  /* tras ganar o perder, el diálogo de fin ofrece repetir el mismo nivel */
  function offerReplay() {
    var s = g();
    if (!s || !s.horde) return;
    var level = s.hordeLevel;
    var box = document.querySelector('#jOver .dialog .row');
    var again = document.getElementById('jOverAgain');
    if (again) again.style.display = 'none';
    /* el panel de logros se abre al terminar y tapa el botón: se cierra */
    var ha = document.getElementById('haPanel');
    if (ha && ha.classList.contains('is-open')) {
      var hx = ha.querySelector('.ha-close');
      if (hx) hx.click(); else ha.classList.remove('is-open');
    }
    if (!box) return;
    var b = document.getElementById('jHordeAgain');
    if (!b) {
      b = document.createElement('button');
      b.className = 'btn'; b.id = 'jHordeAgain';
      box.insertBefore(b, box.firstChild);
    }
    b.style.display = '';
    b.textContent = T('again', { n: level });
    b.onclick = function () {
      var rb = document.getElementById('jRestart');
      if (rb) rb.click();
      b.style.display = 'none';
      if (again) again.style.display = '';
      showPanel(true);
      render();
      start(level, true);
    };
  }

  /* el idioma de la web cambia sin recargar: el panel se rehace en el nuevo */
  function followLang() {
    var l = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2).toLowerCase();
    if (!TX[l]) l = 'es';
    if (l === LG) return;
    LG = l;
    render();
  }

  function boot() {
    document.addEventListener('langchange', followLang);
    buildPanel();
    hook();
    var rb = document.getElementById('jRestart');
    if (rb) rb.addEventListener('click', function (e) {
      /* la vuelta a la preparación del motor se atasca con la horda viva
         (su biblioteca son objetos): se hace aquí y se corta el evento */
      var s = g();
      if (!s || !s.horde) { showPanel(true); return; }
      e.preventDefault(); e.stopImmediatePropagation();
      clearInterval(millTimer);
      clearHud();
      delete s.horde; delete s.hordeLevel; s.hordeCube = null;
      if (s.ai) { s.ai.horde = false; s.ai.lib = []; s.ai.bf = []; }
      var over = document.getElementById('jOver');
      if (over) over.classList.remove('on');
      var tb = document.getElementById('jTable'), st = document.getElementById('jSetup');
      if (tb) tb.style.display = 'none';
      if (st) st.style.display = 'block';
      var jg = document.getElementById('jugar'), mn = document.querySelector('main');
      if (jg) jg.classList.remove('playing');
      if (mn) mn.classList.remove('wide', 'playing');
      document.body.classList.remove('playing');
      var b = document.getElementById('jHordeAgain'), a = document.getElementById('jOverAgain');
      if (b) b.style.display = 'none';
      if (a) a.style.display = '';
      showPanel(true);
      render();
    }, true);
    if (!document.body.classList.contains('playing')) showPanel(true);
    window.HORDE = {
      version: VERSION, start: start, levels: function () { return window.HORDE_CUBES || []; },
      best: function () { return read(); }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
