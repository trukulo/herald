/* ===== Encuentro Pro del Heraldo: mejor de tres con vetos · capa cap-pro (3 dic 2026) =====
 *
 * El formato (documento, §7.5 y protocolo): la primera partida del encuentro se juega con
 * colores libres; en la segunda y la tercera cada jugador veta **cualquiera de los cinco
 * colores**, en simultáneo, y el color vetado sale del pool de esa partida. Gana quien llegue a dos.
 *
 * Cómo se engancha sin tocar el motor:
 *   - Añade «Encuentro Pro (mejor de 3)» a la pantalla de preparación (`cap-setup`).
 *   - Envuelve `endGame`: al terminar una partida con el modo activo, abre este panel con el
 *     marcador, el veto del rival y la elección de colores de la siguiente.
 *   - Construye los mazos con las mismas piezas de `cap-setup` (`window.__capApi`) y arranca con
 *     el mismo camino que «Empezar partida» (`window.__capDeckPair` + clic en `#jStart`).
 *
 * Interfaz y textos son propios (ES/EN/FR) para no engordar los diccionarios del tablero.
 */
(function () {
  'use strict';
  if (typeof FORMAT === 'undefined' || FORMAT !== 'captain') return;

  var COLORS = ['W', 'U', 'B', 'R', 'G'];
  var TX = {
    es: {
      mode: 'Heraldo Pro (mejor de 3)',
      title: 'Heraldo Pro · partida {n}',
      titleEnd: 'Serie terminada',
      score: 'Tú {a} · IA {b}',
      firstGame: 'Primera partida: colores libres, sin vetos.',
      vetoL: 'Tu veto (cualquier color)',
      vetoInfoL: 'El rival veta',
      colorsL: 'Tus colores para la siguiente',
      c1L: 'Color 1', c2L: 'Color 2',
      vetoNote: 'El color vetado no se puede usar en esta partida. Puedes vetar cualquiera de los cinco y repetir el mismo.',
      usedPair: 'Esa pareja ya se jugó en este encuentro: elige otra.',
      sameColors: 'Los dos colores deben ser distintos.',
      prep: 'Preparando la siguiente partida…',
      go: 'Jugar la siguiente',
      end: 'Dejar el encuentro',
      again: 'Otro encuentro',
      win: 'Ganas el encuentro {a}–{b}',
      lose: 'Pierdes el encuentro {a}–{b}',
      log: 'Registro',
      j: 'J{n}',
      winY: 'ganas', winA: 'gana la IA',
      noVeto: 'sin vetos',
      myVeto: 'vetas {c}', aiVeto: 'la IA veta {c}',
      pair: '{a} vs {b}',
      err: 'No se pudo preparar la partida: {e}',
      lang: 'Idioma'
    },
    en: {
      mode: 'Herald Pro (best of three)',
      title: 'Herald Pro · game {n}',
      titleEnd: 'Series finished',
      score: 'You {a} · AI {b}',
      firstGame: 'First game: free colours, no vetoes.',
      vetoL: 'Your veto (any colour)',
      vetoInfoL: 'The opponent vetoes',
      colorsL: 'Your colours for the next game',
      c1L: 'Colour 1', c2L: 'Colour 2',
      vetoNote: 'The vetoed colour cannot be used in this game. You may veto any of the five and repeat the same one.',
      usedPair: 'That pair was already played in this match: pick another.',
      sameColors: 'The two colours must be different.',
      prep: 'Preparing the next game…',
      go: 'Play the next game',
      end: 'Leave the match',
      again: 'Another match',
      win: 'You win the match {a}–{b}',
      lose: 'You lose the match {a}–{b}',
      log: 'Log',
      j: 'G{n}',
      winY: 'you win', winA: 'the AI wins',
      noVeto: 'no vetoes',
      myVeto: 'you veto {c}', aiVeto: 'the AI vetoes {c}',
      pair: '{a} vs {b}',
      err: 'Could not prepare the game: {e}',
      lang: 'Language'
    },
    fr: {
      mode: 'Héraut Pro (au meilleur des trois)',
      title: 'Héraut Pro · partie {n}',
      titleEnd: 'Série terminée',
      score: 'Toi {a} · IA {b}',
      firstGame: 'Première partie : couleurs libres, sans vetos.',
      vetoL: 'Ton veto (n’importe quelle couleur)',
      vetoInfoL: 'L’adversaire vète',
      colorsL: 'Tes couleurs pour la partie suivante',
      c1L: 'Couleur 1', c2L: 'Couleur 2',
      vetoNote: 'La couleur vetée ne peut pas être utilisée dans cette partie. Tu peux véter n’importe laquelle des cinq et répéter la même.',
      usedPair: 'Cette paire a déjà été jouée dans la rencontre : choisis-en une autre.',
      sameColors: 'Les deux couleurs doivent être différentes.',
      prep: 'Préparation de la partie suivante…',
      go: 'Jouer la suivante',
      end: 'Quitter la rencontre',
      again: 'Nouvelle rencontre',
      win: 'Tu gagnes la rencontre {a}–{b}',
      lose: 'Tu perds la rencontre {a}–{b}',
      log: 'Journal',
      j: 'P{n}',
      winY: 'tu gagnes', winA: 'l’IA gagne',
      noVeto: 'sans vetos',
      myVeto: 'tu vètes {c}', aiVeto: 'l’IA vète {c}',
      pair: '{a} vs {b}',
      err: 'Impossible de préparer la partie : {e}',
      lang: 'Langue'
    }
  };
  var PRO = { on: false, game: 0, wins: { you: 0, ai: 0 }, mine: [], ai: [], pairsMine: [], pairsAi: [], log: [], vetoMe: null, vetoAi: null };

  function lang() { return String(document.documentElement.lang || 'es').slice(0, 2).toLowerCase(); }
  function tx(k, v) {
    var d = TX[lang()] || TX.es, s = d[k] != null ? d[k] : (TX.es[k] != null ? TX.es[k] : k);
    return String(s).replace(/\{(\w+)\}/g, function (m, n) { return v && v[n] != null ? v[n] : m; });
  }
  function colorName(c) { try { return t('color.' + c); } catch (e) { return c; } }
  function key(cols) { return (cols || []).slice().sort().join(''); }
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------------------------------------------------------------- interfaz */
  var UI = null;
  function build() {
    if (UI) return UI;
    var host = document.createElement('div');
    host.id = 'cprOver';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.innerHTML =
      '<div class="cpr-card">' +
      '<h2 id="cprTitle"></h2>' +
      '<p class="cpr-score" id="cprScore"></p>' +
      '<p class="cpr-sub" id="cprSub"></p>' +
      '<div id="cprForm">' +
      '<div class="cpr-row"><label><span id="cprVetoL"></span><select id="cprVeto"></select></label>' +
      '<label><span id="cprVetoInfoL"></span><span class="cpr-info" id="cprVetoInfo"></span></label></div>' +
      '<div class="cpr-row"><label><span id="cprC1L"></span><select id="cprC1"></select></label>' +
      '<label><span id="cprC2L"></span><select id="cprC2"></select></label></div>' +
      '<p class="cpr-note" id="cprNote"></p>' +
      '<div class="cpr-actions"><button type="button" class="btn" id="cprGo"></button>' +
      '<button type="button" class="btn sec" id="cprEnd"></button>' +
      '<span class="mu sm" id="cprStatus"></span></div>' +
      '</div>' +
      '<div id="cprDone" style="display:none">' +
      '<div class="cpr-actions"><button type="button" class="btn" id="cprAgain"></button>' +
      '<button type="button" class="btn sec" id="cprEnd2"></button></div>' +
      '</div>' +
      '<div class="cpr-log"><b id="cprLogT"></b><ul id="cprLog"></ul></div>' +
      '</div>';
    document.body.appendChild(host);
    UI = { over: host };
    el('cprGo').onclick = nextGame;
    el('cprEnd').onclick = leave;
    el('cprAgain').onclick = restart;
    el('cprEnd2').onclick = leave;
    host.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); leave(); } });
    return UI;
  }

  function renderLog() {
    var rows = PRO.log.map(function (r) {
      var veto = [];
      /* vetoMe = el color que me quita la IA; vetoAi = el que le quito yo */
      if (r.vetoMe) veto.push(tx('aiVeto', { c: colorName(r.vetoMe) }));
      if (r.vetoAi) veto.push(tx('myVeto', { c: colorName(r.vetoAi) }));
      return '<li><b>' + tx('j', { n: r.n }) + '</b> ' +
        esc(tx('pair', { a: r.mine.join('') || '—', b: r.ai.join('') || '—' })) + ' · ' +
        esc(r.win === 'you' ? tx('winY') : tx('winA')) + ' · ' +
        esc(veto.length ? veto.join('; ') : tx('noVeto')) + '</li>';
    });
    el('cprLog').innerHTML = rows.join('');
    el('cprLogT').textContent = tx('log');
  }

  function open() { build(); el('cprOver').classList.add('on'); }

  /* ---------------------------------------------------------------- estado */
  function firstGame() {
    var last = window.__capLast || {};
    PRO.mine = ((last.mine && last.mine.identity) || []).slice();
    PRO.ai = ((last.opp && last.opp.identity) || []).slice();
    PRO.game = 1;
    PRO.wins = { you: 0, ai: 0 };
    PRO.log = [];
    PRO.pairsMine = PRO.mine.length ? [key(PRO.mine)] : [];
    PRO.pairsAi = PRO.ai.length ? [key(PRO.ai)] : [];
    PRO.vetoMe = null; PRO.vetoAi = null;
    /* la colección del encuentro manda (C3): mismo set y mismo nombre en las tres partidas */
    PRO.set = String(((last.mine && last.mine.sets) || 'FDN')).toLowerCase();
    PRO.name = (last.mine && last.mine.name) || '';
    PRO.on = true;
  }

  /* ---------------------------------------------------------------- partida */
  function afterGame(winner) {
    var box = el('cpsPro');
    /* la casilla es el interruptor: si se desmarca, el encuentro deja de seguir */
    if (!(box && box.checked)) { PRO.on = false; return; }
    if (!PRO.on) firstGame();
    PRO.wins[winner === 'you' ? 'you' : 'ai']++;
    PRO.log.push({ n: PRO.game, mine: PRO.mine.slice(), ai: PRO.ai.slice(), win: winner === 'you' ? 'you' : 'ai', vetoMe: PRO.vetoMe, vetoAi: PRO.vetoAi });
    if (PRO.wins.you >= 2 || PRO.wins.ai >= 2) return finish();
    vetoStep();
  }

  /* heurística del rival: veta el color mío con más cartas no tierra de coste ≤3 */
  function pickAiVeto() {
    var cards = ((window.__capLast && window.__capLast.mine && window.__capLast.mine.cards) || []);
    var safe = (typeof cardOfSafe === 'function') ? cardOfSafe : (typeof cardOf === 'function' ? cardOf : null);
    var best = null, bestN = -1;
    PRO.mine.forEach(function (col) {
      var n = 0;
      cards.forEach(function (nm) {
        var c = safe ? safe(nm) : null;
        if (!c || c.land) return;
        var ci = c.ci || c.colors || [];
        if (ci.indexOf(col) < 0) return;
        if ((c.cmc || 0) <= 3) n++;
      });
      if (n > bestN) { bestN = n; best = col; }
    });
    return best || PRO.mine[Math.floor(Math.random() * PRO.mine.length)];
  }

  /* colores del rival menos el que yo veto; si no llega a dos, se completa al azar */
  function fitColors(base, avoid, used) {
    var out = base.filter(function (c) { return avoid.indexOf(c) < 0; });
    out = out.slice(0, 2);
    var libres = shuffle(COLORS.filter(function (c) { return avoid.indexOf(c) < 0 && out.indexOf(c) < 0; }));
    while (out.length < 2 && libres.length) out.push(libres.shift());
    /* sin repetir pareja: si ya se jugó, se cambia el segundo color */
    var guard = 0;
    while (out.length === 2 && used.indexOf(key(out)) >= 0 && libres.length && guard++ < 12) {
      var alt = libres.shift();
      if (avoid.indexOf(alt) < 0) out[1] = alt;
    }
    return out;
  }

  function vetoStep() {
    var next = PRO.game + 1;
    build(); open();
    el('cprForm').style.display = '';
    el('cprDone').style.display = 'none';
    el('cprTitle').textContent = tx('title', { n: next });
    el('cprScore').textContent = tx('score', { a: PRO.wins.you, b: PRO.wins.ai });
    el('cprSub').textContent = PRO.game === 1 ? tx('firstGame') : '';
    el('cprVetoL').textContent = tx('vetoL');
    el('cprVetoInfoL').textContent = tx('vetoInfoL');
    el('cprC1L').textContent = tx('c1L');
    el('cprC2L').textContent = tx('c2L');
    el('cprNote').textContent = tx('vetoNote');
    el('cprGo').textContent = tx('go');
    el('cprEnd').textContent = tx('end');
    el('cprStatus').textContent = '';

    /* el rival veta uno de mis colores: el que más criaturas baratas me quita */
    PRO.vetoMe = PRO.mine.length ? pickAiVeto() : null;
    el('cprVetoInfo').textContent = PRO.vetoMe ? colorName(PRO.vetoMe) : '—';

    /* yo veteo cualquiera de los cinco colores */
    el('cprVeto').innerHTML = COLORS.map(function (c) { return '<option value="' + c + '">' + esc(colorName(c)) + '</option>'; }).join('');
    var libres = COLORS.filter(function (c) { return PRO.vetoMe ? c !== PRO.vetoMe : true; });
    var opts = libres.map(function (c) { return '<option value="' + c + '">' + esc(colorName(c)) + '</option>'; }).join('');
    el('cprC1').innerHTML = opts; el('cprC2').innerHTML = opts;
    var propios = PRO.mine.filter(function (c) { return libres.indexOf(c) >= 0; });
    el('cprC1').value = propios[0] || libres[0];
    el('cprC2').value = propios[1] || libres[1] || libres[0];
    renderLog();
    setTimeout(function () { try { el('cprGo').focus(); } catch (e) { } }, 30);
  }

  async function nextGame() {
    var st = el('cprStatus'), btn = el('cprGo');
    var c1 = el('cprC1').value, c2 = el('cprC2').value, veto = el('cprVeto').value;
    if (!c1 || !c2 || c1 === c2) { st.textContent = tx('sameColors'); return; }
    if (PRO.pairsMine.indexOf(key([c1, c2])) >= 0) { st.textContent = tx('usedPair'); return; }
    btn.disabled = true; st.textContent = tx('prep');
    try {
      var api = window.__capApi;
      if (!api) throw new Error('cap-setup');
      PRO.vetoAi = veto || null;
      var mine = await deckFor([c1, c2], api);
      var aiCols = fitColors(PRO.ai.filter(function (c) { return c !== veto; }), [], PRO.pairsAi);
      var opp = await deckFor(aiCols, api);
      PRO.mine = [c1, c2]; PRO.ai = aiCols.slice();
      PRO.pairsMine.push(key(PRO.mine)); PRO.pairsAi.push(key(PRO.ai));
      PRO.game += 1;
      st.textContent = '';
      if (el('cprOver')) el('cprOver').classList.remove('on');
      api.close();
      api.start(mine, opp);
    } catch (e) {
      console.error('cap-pro', e);
      st.textContent = tx('err', { e: (e && e.message) || e });
    } finally { btn.disabled = false; }
  }

  async function deckFor(cols, api) {
    var cards = [], got = [];
    for (var i = 0; i < cols.length; i++) {
      var p = await api.gen(cols[i], String(PRO.set || 'fdn'));
      cards = cards.concat((p && p.cards) || []);
      got.push(cols[i]);
    }
    var cap = api.cap(cards);
    var set = String(PRO.set || 'fdn').toLowerCase();
    return { id: 'cap_' + (Math.random() * 1e9 | 0),
      name: PRO.name ? PRO.name + ' · ' + cols.join('') : 'Herald ' + cols.join(''), cards: cards,
      captain: cap, commander: cap, identity: cols.slice(), sets: set.toUpperCase(),
      source: set === 'fdn' ? 'fdn' : 'collection', basicArt: {}, basicArtLang: '' };
  }

  function finish() {
    build(); open();
    el('cprForm').style.display = 'none';
    el('cprDone').style.display = '';
    el('cprTitle').textContent = tx('titleEnd');
    el('cprScore').textContent = tx('score', { a: PRO.wins.you, b: PRO.wins.ai });
    el('cprSub').textContent = PRO.wins.you > PRO.wins.ai
      ? tx('win', { a: PRO.wins.you, b: PRO.wins.ai }) : tx('lose', { a: PRO.wins.ai, b: PRO.wins.you });
    el('cprAgain').textContent = tx('again');
    el('cprEnd2').textContent = tx('end');
    renderLog();
  }

  function leave() {
    if (el('cprOver')) el('cprOver').classList.remove('on');
    PRO.on = false;
  }

  function restart() {
    PRO.on = false; PRO.set = ''; PRO.name = '';
    leave();
    var b = el('jStart'); if (b) b.click();
  }

  /* ---------------------------------------------------------------- gancho */
  var hooked = false;
  function hook() {
    if (hooked || typeof window.endGame !== 'function') return;
    var base = window.endGame;
    window.endGame = function (w) {
      base.apply(this, arguments);
      try { afterGame(w); } catch (e) { console.error('cap-pro', e); }
    };
    hooked = true;
  }

  /* la casilla vive en la pantalla de preparación, que se construye al abrirla */
  function injectMode() {
    if (el('cpsPro')) {
      /* el idioma puede cambiar con la pantalla ya construida */
      var lbl = el('cpsProL');
      if (lbl) lbl.textContent = tx('mode');
      return;
    }
    var step1 = el('cpsStep1');
    if (!step1) return;
    var wrap = document.createElement('div');
    wrap.className = 'cps-modes';
    wrap.innerHTML = '<label class="cps-rad"><input type="checkbox" id="cpsPro"><span id="cpsProL"></span></label>';
    var actions = step1.querySelector('.cps-actions');
    if (actions) step1.insertBefore(wrap, actions); else step1.appendChild(wrap);
    el('cpsProL').textContent = tx('mode');
  }

  function boot() {
    hook();
    if (!window.endGame) setTimeout(boot, 400);
    var mo = new MutationObserver(function () {
      injectMode();
      if (el('cpsPro')) mo.disconnect();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('langchange', injectMode);
    /* el botón construye la pantalla al pulsarlo: se reintenta al volver el foco */
    document.addEventListener('click', function () { setTimeout(injectMode, 80); }, true);
    setTimeout(injectMode, 600);
    window.__capProDebug = { afterGame: afterGame, state: PRO, tx: tx, inject: injectMode };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
