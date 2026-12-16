/* ============================================================
   War of the Worlds: a tournament match on the real board.

   Uses the game engine of the page (startGame, G.auto, the board) and the
   decks of data/war/collections.json. Two AI seats play a best of three with
   one veto each. A commentary bar reads the engine log, and the two players
   get speech bubbles with their own lines.

   No rules are changed here: the board, the stack and the AI are the ones of
   the app. This layer only builds the decks, starts the game and talks.
   ============================================================ */
(function () {
  'use strict';

  var VERSION = '20261214a';
  var COL = ['W', 'U', 'B', 'R', 'G'];
  var BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  var NAME = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };

  var S = {
    worlds: null,
    collections: null,
    audit: null,
    match: null,
    game: 0,
    score: [0, 0],
    pairs: ['', ''],
    lastLog: 0,
    voice: 0
  };

  var TX = {
    title: 'War of the Worlds',
    start: 'Start game',
    next: 'Next game',
    rules: 'Rules check',
    close: 'Close',
    veto: 'Veto',
    pick: 'Pick a match',
    loading: 'Loading the tournament…',
    noEngine: 'The game engine is not ready yet.',
    game: 'Game',
    score: 'Score'
  };

  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  function get(url) {
    return fetch(url).then(function (r) { return r.json(); });
  }

  /* ------------------------------------------------------------ decks */
  function deckFor(world, pair, label) {
    var cards = [];
    pair.split('').forEach(function (c) {
      var pack = world.packs[c];
      pack.creatures.concat(pack.spells).forEach(function (card) { cards.push(card.name); });
    });
    pair.split('').forEach(function (c) {
      for (var i = 0; i < 8; i++) cards.push(BASIC[c]);
    });
    return { name: label, cards: cards, captain: null };
  }

  function worldOf(code) {
    var list = (S.collections && S.collections.sets) || [];
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return list[i];
    return null;
  }

  /* ------------------------------------------------------------- panel */
  function panel() {
    var box = el('div', 'wwm-panel');
    box.id = 'wwmPanel';
    box.innerHTML =
      '<div class="wwm-head"><b>' + TX.title + '</b>' +
      '<button class="wwm-x" type="button" aria-label="close">×</button></div>' +
      '<div class="wwm-body">' +
      '<label class="wwm-lab">' + TX.pick +
      '<select id="wwmMatch" class="wwm-select"></select></label>' +
      '<div id="wwmVeto" class="wwm-veto"></div>' +
      '<div id="wwmScore" class="wwm-score"></div>' +
      '<div class="wwm-row">' +
      '<button id="wwmStart" class="wwm-btn primary" type="button">' + TX.start + '</button>' +
      '<button id="wwmRules" class="wwm-btn" type="button">' + TX.rules + '</button>' +
      '</div>' +
      '<div id="wwmRulesBox" class="wwm-rules" hidden></div>' +
      '</div>';
    document.body.appendChild(box);
    box.querySelector('.wwm-x').addEventListener('click', function () { box.classList.remove('on'); });
    return box;
  }

  function fillMatches(sel) {
    sel.innerHTML = '';
    S.worlds.matches.forEach(function (m, i) {
      var stage = m.round === 'SF' ? 'Semi-final' : m.round === 'F' ? 'Final' : 'Round ' + m.round;
      var o = el('option', null, stage + ' · ' + m.a.world.toUpperCase() + ' vs ' + m.b.world.toUpperCase());
      o.value = i;
      sel.appendChild(o);
    });
  }

  function showMatch(i) {
    S.match = S.worlds.matches[i];
    S.game = 0;
    S.score = [0, 0];
    S.pairs = [S.match.games[0].a.pair, S.match.games[0].b.pair];
    var v = document.getElementById('wwmVeto');
    v.innerHTML = '<span><b>' + S.match.a.name + '</b> bans ' + S.match.veto.a + '</span>' +
      '<span><b>' + S.match.b.name + '</b> bans ' + S.match.veto.b + '</span>';
    scoreLine();
    document.getElementById('wwmRulesBox').hidden = true;
  }

  function scoreLine() {
    var box = document.getElementById('wwmScore');
    if (!box) return;
    box.innerHTML = '<span>' + S.match.a.name + ' <b>' + S.score[0] + '</b></span>' +
      '<span>' + S.match.b.name + ' <b>' + S.score[1] + '</b></span>' +
      '<span>' + TX.game + ' ' + (S.game + 1) + ' · ' + S.pairs[0] + ' vs ' + S.pairs[1] + '</span>';
  }

  /* ------------------------------------------------------------- start */
  function startGameNow() {
    if (typeof window.startGame !== 'function') {
      alert(TX.noEngine);
      return;
    }
    var wa = worldOf(S.match.a.world), wb = worldOf(S.match.b.world);
    if (!wa || !wb) return;
    var da = deckFor(wa, S.pairs[0], S.match.a.name + ' · ' + wa.set);
    var db = deckFor(wb, S.pairs[1], S.match.b.name + ' · ' + wb.set);
    document.getElementById('wwmPanel').classList.remove('on');
    try { if (typeof go === 'function') go('jugar'); } catch (e) {}
    window.startGame(da, db, 'duel');
    autoDrive();
    watchGame();
  }

  /* The board is the app's board: we only press the buttons a player would press. */
  function autoDrive() {
    var timer = setInterval(function () {
      if (typeof G === 'undefined' || !G) return;
      var keep = document.getElementById('jMullKeep');
      if (keep && keep.offsetParent !== null) keep.click();
      var skip = document.querySelector('[data-a="skip"]');
      if (skip && skip.offsetParent !== null) skip.click();
      try { G.auto = true; } catch (e) {}
      if (G.over) { clearInterval(timer); return; }
      if (G.turn === 'you' && G.phase === 'main1' && typeof autoPlayYou === 'function') {
        autoPlayYou();
      }
    }, 2400);
  }

  /* -------------------------------------------------------- commentary */
  function bar() {
    var b = document.getElementById('wwmBar');
    if (b) return b;
    b = el('div', 'wwm-bar');
    b.id = 'wwmBar';
    b.innerHTML = '<div class="wwm-who"><span id="wwmWho">Marta</span>' +
      '<em id="wwmRole">play-by-play</em></div><p id="wwmLine">…</p>';
    document.body.appendChild(b);
    return b;
  }

  function say(text, big) {
    var b = bar();
    var who = S.voice % 2 === 0 ? 'Marta' : 'Chad';
    S.voice++;
    b.querySelector('#wwmWho').textContent = who;
    b.querySelector('#wwmRole').textContent = who === 'Marta' ? 'play-by-play' : 'colour';
    b.querySelector('#wwmLine').textContent = text;
    b.classList.toggle('big', !!big);
    b.classList.add('on');
  }

  function bubble(side, text) {
    var box = document.getElementById('wwmBubble' + side);
    if (!box) return;
    box.textContent = text;
    box.classList.add('on');
    setTimeout(function () { box.classList.remove('on'); }, 4200);
  }

  function watchGame() {
    var seen = 0;
    var timer = setInterval(function () {
      if (typeof G === 'undefined' || !G || !G.log) return;
      if (G.log.length > seen) {
        var fresh = G.log.slice(seen);
        seen = G.log.length;
        fresh.forEach(function (l) {
          if (!l || !l.t) return;
          say(l.t, /win|wins|gana|vida|life/i.test(l.t));
        });
      }
      if (G.over) {
        clearInterval(timer);
        finishGame();
      }
    }, 1200);
    setInterval(function () {
      var w = Math.random() < 0.5 ? 0 : 1;
      var world = worldOf(w === 0 ? S.match.a.world : S.match.b.world);
      var lines = (world && world.banter) || [];
      if (lines.length) bubble(w === 0 ? 'A' : 'B', lines[Math.floor(Math.random() * lines.length)]);
    }, 14000);
  }

  function finishGame() {
    var win = 0;
    try {
      win = (G.seats && G.seats[0] && G.seats[0].life > 0) ? 0 : 1;
    } catch (e) { win = 0; }
    S.score[win] += 1;
    S.game += 1;
    say((win === 0 ? S.match.a.name : S.match.b.name) + ' takes game ' + S.game + '.', true);
    var panelBox = document.getElementById('wwmPanel');
    if (panelBox) {
      panelBox.classList.add('on');
      var btn = document.getElementById('wwmStart');
      btn.textContent = S.score[0] === 2 || S.score[1] === 2 ? TX.start : TX.next;
    }
    scoreLine();
  }

  /* ------------------------------------------------------- rules check */
  function rulesCheck() {
    var box = document.getElementById('wwmRulesBox');
    if (!box.hidden) { box.hidden = true; return; }
    if (!S.audit) { box.textContent = TX.loading; box.hidden = false; return; }
    var html = '<p class="wwm-note">' + S.audit.note + '</p><div class="wwm-cols">';
    [S.match.a, S.match.b].forEach(function (side) {
      var cards = S.audit.sets[side.world] || {};
      var names = Object.keys(cards);
      var bad = names.filter(function (n) { return cards[n].missing.length; });
      html += '<div><h4>' + side.name + ' · ' + side.world.toUpperCase() + '</h4>' +
        '<p class="' + (bad.length ? 'bad' : 'ok') + '">' + names.length + ' cards checked · ' +
        (bad.length ? bad.length + ' flagged' : 'every mechanic has code') + '</p>';
      html += bad.length
        ? '<ul>' + bad.map(function (n) {
          return '<li>' + n + ' — ' + cards[n].missing.join(', ') + '</li>';
        }).join('') + '</ul>'
        : '<ul><li class="ok">Nothing to flag.</li></ul>';
      html += '</div>';
    });
    html += '</div>';
    box.innerHTML = html;
    box.hidden = false;
  }

  /* -------------------------------------------------------------- boot */
  function boot() {
    if (typeof window.startGame !== 'function') {
      setTimeout(boot, 800);
      return;
    }
    try { if (typeof setLang === 'function') setLang('en'); } catch (e) {}
    var box = panel();
    var sel = box.querySelector('#wwmMatch');
    Promise.all([get('data/war/worlds.json'), get('data/war/collections.json')])
      .then(function (res) {
        S.worlds = res[0];
        S.collections = res[1];
        fillMatches(sel);
        showMatch(0);
        get('data/war/rules_audit.json').then(function (a) { S.audit = a; }).catch(function () {});
      })
      .catch(function (e) {
        box.querySelector('.wwm-body').textContent = 'Cannot load the tournament data: ' + e.message;
      });

    sel.addEventListener('change', function (e) { showMatch(Number(e.target.value)); });
    box.querySelector('#wwmStart').addEventListener('click', startGameNow);
    box.querySelector('#wwmRules').addEventListener('click', rulesCheck);

    var open = el('button', 'wwm-open', '⚔ War of the Worlds');
    open.type = 'button';
    open.addEventListener('click', function () { box.classList.toggle('on'); });
    document.body.appendChild(open);

    var bA = el('div', 'wwm-bubble'); bA.id = 'wwmBubbleA';
    var bB = el('div', 'wwm-bubble'); bB.id = 'wwmBubbleB';
    document.body.appendChild(bA);
    document.body.appendChild(bB);
  }

  window.WAR_MODE = { version: VERSION, state: S, start: startGameNow };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
