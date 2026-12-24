/* War of the Worlds: replay of the Herald tournament.
   Reads data/war/worlds.json and plays every match as a broadcast:
   two commentators, subtitles, life totals and low-volume sound effects.
   The sound is synthesised in the browser, so there are no audio files. */
(function () {
  'use strict';

  var VERSION = '20261224b';
  var DATA_URL = 'data/war/worlds.json';
  /* Optional broadcast file: war.html?data=data/war/worlds_swiss48_champs.json */
  (function () {
    var m = /[?&]data=([^&#]+)/.exec(location.search || '');
    if (!m) return;
    var v = '';
    try { v = decodeURIComponent(m[1]); } catch (e) { return; }
    if (/^data\/war\/[A-Za-z0-9_.-]+\.json$/.test(v) && v.indexOf('..') < 0) DATA_URL = v;
  })();
  var BASE_MS = 2600;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var el = function (tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  };

  var state = {
    data: null,
    audit: null,
    collections: null,
    cardMap: null,
    match: null,
    index: 0,
    timer: null,
    playing: false,
    speed: 1.5,
    volume: 0.12,
    field: { a: [], b: [] },
    lands: { a: 0, b: 0 },
    sides: { a: null, b: null },
    uids: 0,
    seen: { a: {}, b: {} },
    seenHand: { a: {}, b: {} },
    seenCards: {},
    attack: null,
    block: null,
    gameIndex: -1,
    zoomTimer: null,
    bubbleAt: 0,
    life: { a: 20, b: 20 },
    tappedLands: { a: {}, b: {} }
  };

  var HERALD_IMG = 'https://cards.scryfall.io/normal/front/c/9/c9fdfebf-98e0-4718-bac3-6eee1cd0623d.jpg?1783909125';
  var LANDS = {
    W: { name: 'Plains', glyph: 'W', bg: '#e7dcc0', ink: '#3b3227', img: 'https://api.scryfall.com/cards/named?exact=Plains&format=image&version=normal' },
    U: { name: 'Island', glyph: 'U', bg: '#3f7fb5', ink: '#eaf4ff', img: 'https://api.scryfall.com/cards/named?exact=Island&format=image&version=normal' },
    B: { name: 'Swamp', glyph: 'B', bg: '#3b3440', ink: '#e6d9f0', img: 'https://api.scryfall.com/cards/named?exact=Swamp&format=image&version=normal' },
    R: { name: 'Mountain', glyph: 'R', bg: '#a8442f', ink: '#ffe9df', img: 'https://api.scryfall.com/cards/named?exact=Mountain&format=image&version=normal' },
    G: { name: 'Forest', glyph: 'G', bg: '#3f6f47', ink: '#e6f5e2', img: 'https://api.scryfall.com/cards/named?exact=Forest&format=image&version=normal' }
  };

  var KEYWORDS = [
    ['Flying', 'flying'], ['First strike', 'fs'], ['Double strike', 'ds'], ['Deathtouch', 'dt'],
    ['Lifelink', 'll'], ['Trample', 'tr'], ['Vigilance', 'vg'], ['Haste', 'hs'], ['Reach', 'rc'],
    ['Menace', 'mn'], ['Defender', 'df'], ['Flash', 'fl'], ['Hexproof', 'hx'], ['Indestructible', 'ind'],
    ['Ward', 'wd'], ['Prowess', 'pr'], ['Scry', 'sc'], ['Protection', 'pt'], ['Wither', 'wt']
  ];

  /* ---------------------------------------------------------- avatars */
  var HAIR = {
    ears: function (c) {
      return '<path d="M30 26 L44 8 L52 30 Z" fill="' + c + '"/>' +
             '<path d="M82 26 L68 8 L60 30 Z" fill="' + c + '"/>' +
             '<path d="M28 44 Q56 14 84 44 Q70 34 56 34 Q42 34 28 44 Z" fill="' + c + '"/>';
    },
    long: function (c) {
      return '<path d="M28 46 Q56 12 84 46 L84 78 Q74 62 56 62 Q38 62 28 78 Z" fill="' + c + '"/>';
    },
    spiky: function (c) {
      return '<path d="M28 40 L36 20 L44 34 L52 16 L60 34 L70 20 L84 40 Q56 26 28 40 Z" fill="' + c + '"/>';
    },
    ponytail: function (c) {
      return '<path d="M28 44 Q56 16 84 44 Q70 32 56 32 Q42 32 28 44 Z" fill="' + c + '"/>' +
             '<path d="M84 44 q18 6 12 30 q-10 -8 -16 -12 Z" fill="' + c + '"/>';
    },
    bold: function (c) {
      return '<path d="M30 40 Q56 20 82 40 Q68 32 56 32 Q44 32 30 40 Z" fill="' + c + '"/>';
    },
    bun: function (c) {
      return '<circle cx="56" cy="20" r="12" fill="' + c + '"/>' +
             '<path d="M28 44 Q56 22 84 44 Q70 34 56 34 Q42 34 28 44 Z" fill="' + c + '"/>';
    },
    curly: function (c) {
      return '<circle cx="34" cy="36" r="10" fill="' + c + '"/><circle cx="78" cy="36" r="10" fill="' + c + '"/>' +
             '<circle cx="48" cy="26" r="11" fill="' + c + '"/><circle cx="64" cy="26" r="11" fill="' + c + '"/>';
    },
    short: function (c) {
      return '<path d="M30 42 Q56 18 82 42 Q56 30 30 42 Z" fill="' + c + '"/>';
    },
    mane: function (c) {
      return '<path d="M26 48 Q56 10 86 48 Q72 30 56 30 Q40 30 26 48 Z" fill="' + c + '"/>' +
             '<circle cx="84" cy="40" r="7" fill="' + c + '"/>';
    },
    wild: function (c) {
      return '<path d="M28 42 L38 18 L46 32 L56 14 L66 32 L74 18 L84 42 Q56 28 28 42 Z" fill="' + c + '"/>';
    },
    bald: function () { return ''; },
    bob: function (c) {
      return '<path d="M28 50 Q56 14 84 50 L84 66 Q70 52 56 52 Q42 52 28 66 Z" fill="' + c + '"/>';
    }
  };

  var ACC = {
    sword: '<path d="M74 78 L96 56 L100 60 L78 82 Z" fill="#dfe6ef"/><rect x="70" y="76" width="10" height="4" fill="#8a6d3b"/>',
    helm: '<path d="M30 40 Q56 16 82 40 L82 30 Q56 6 30 30 Z" fill="#b9c3cf"/>',
    goggles: '<circle cx="44" cy="52" r="9" fill="none" stroke="#c9a227" stroke-width="4"/>' +
             '<circle cx="68" cy="52" r="9" fill="none" stroke="#c9a227" stroke-width="4"/>',
    visor: '<rect x="34" y="46" width="44" height="10" rx="5" fill="#3ad0c8" opacity="0.85"/>',
    signet: '<circle cx="56" cy="96" r="6" fill="#c9a227"/>',
    torch: '<path d="M92 74 l6 -14 l6 14 z" fill="#f08a3c"/>',
    lantern: '<rect x="88" y="66" width="12" height="16" rx="3" fill="#e8c574"/>',
    book: '<rect x="84" y="74" width="16" height="12" rx="2" fill="#2f6f95"/>',
    pridemate: '<circle cx="88" cy="80" r="7" fill="#fff8e7"/>',
    flame: '<path d="M90 82 q6 -16 10 -2 q-4 8 -10 2 z" fill="#e2685a"/>',
    clock: '<circle cx="90" cy="76" r="8" fill="none" stroke="#c9a227" stroke-width="3"/>',
    shield: '<path d="M84 70 h16 v14 q-8 8 -16 0 z" fill="#8a8f9c"/>'
  };

  function portrait(file, ring, size) {
    if (!file) return '';
    return '<img class="ww-portrait" src="' + file + '" alt="player portrait" ' +
      'width="' + size + '" height="' + size + '" style="border-color:' + ring + '">';
  }

  function face(w, ring, size) {
    if (w && w.portrait) {
      /* If the portrait file is missing, fall back to the drawn avatar. */
      var svg = avatar(w && w.avatar, ring).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
      var fb = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      return '<img class="ww-portrait" src="' + w.portrait + '" alt="player portrait" ' +
        'width="' + (size || 112) + '" height="' + (size || 112) + '" style="border-color:' + ring + '" ' +
        'data-fb="' + fb + '" onerror="this.onerror=null;this.src=this.getAttribute(\'data-fb\')">';
    }
    return avatar(w && w.avatar, ring);
  }

  function avatar(av, ring) {
    var skin = (av && av.skin) || '#f2cba8';
    var hair = (av && av.hair) || '#3a2a1e';
    var style = (av && av.style) || 'short';
    var acc = (av && av.acc) || '';
    var shirt = (av && av.shirt) || '#c9a227';
    var hairPath = (HAIR[style] || HAIR.short)(hair);
    return '<svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label="player avatar">' +
      '<circle cx="56" cy="56" r="52" fill="#141a2b" stroke="' + ring + '" stroke-width="3"/>' +
      '<path d="M20 108 q36 -30 72 0 z" fill="' + shirt + '"/>' +
      '<circle cx="56" cy="54" r="26" fill="' + skin + '"/>' +
      '<circle cx="47" cy="52" r="3.4" fill="#1b2029"/><circle cx="65" cy="52" r="3.4" fill="#1b2029"/>' +
      '<path d="M50 64 q6 5 12 0" stroke="#1b2029" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      hairPath + (ACC[acc] || '') +
      '</svg>';
  }

  /* ----------------------------------------------------------- sound */
  var audio = { ctx: null, master: null };

  function audioInit() {
    if (audio.ctx) return;
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    audio.ctx = new C();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = state.volume;
    audio.master.connect(audio.ctx.destination);
  }

  function tone(freq, dur, type, gain) {
    if (!audio.ctx) return;
    var t = audio.ctx.currentTime;
    var o = audio.ctx.createOscillator();
    var g = audio.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain || 0.5, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audio.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, gain, filterHz) {
    if (!audio.ctx) return;
    var ctx = audio.ctx;
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterHz || 900;
    f.Q.value = 0.9;
    var g = ctx.createGain();
    g.gain.value = gain || 0.4;
    src.connect(f).connect(g).connect(audio.master);
    src.start();
  }

  function sfx(name) {
    if (!audio.ctx || !name) return;
    switch (name) {
      case 'cast': tone(520, 0.16, 'triangle', 0.35); break;
      case 'land': tone(180, 0.16, 'sine', 0.25); noise(0.05, 350, 0.12); break;
      case 'creature': tone(520, 0.12, 'triangle', 0.3); break;
      case 'attack': noise(0.08, 2200, 0.22); tone(360, 0.08, 'triangle', 0.18); break;
      case 'block': tone(200, 0.07, 'square', 0.25); tone(110, 0.1, 'sine', 0.18); break;
      case 'turn': tone(523, 0.08, 'sine', 0.18); tone(784, 0.12, 'sine', 0.18); break;
      case 'damage': tone(170, 0.16, 'sawtooth', 0.35); noise(0.08, 280, 0.18); break;
      case 'die': tone(150, 0.35, 'sawtooth', 0.38); noise(0.25, 220, 0.25); break;
      case 'hit': noise(0.22, 0.5, 420); tone(150, 0.18, 'sawtooth', 0.22); break;
      case 'zap': tone(880, 0.12, 'square', 0.22); tone(1320, 0.1, 'sine', 0.16); break;
      case 'crack': noise(0.14, 0.45, 1800); break;
      case 'draw': noise(0.16, 0.18, 3000); break;
      case 'crowd': noise(0.9, 0.22, 700); break;
      case 'win': tone(523, 0.5, 'sine', 0.3); tone(659, 0.5, 'sine', 0.26); tone(784, 0.6, 'sine', 0.3); break;
      default: break;
    }
  }

  /* ------------------------------------------------------- rendering */
  function worldOf(code) {
    for (var i = 0; i < state.data.worlds.length; i++) {
      if (state.data.worlds[i].code === code) return state.data.worlds[i];
    }
    return null;
  }

  function ringOf(code) {
    var map = { W: '#d6ba7a', U: '#5a9ccc', B: '#a88cb4', R: '#d66046', G: '#7eb074' };
    var w = worldOf(code);
    return map[(w && w.best_pair || 'W')[0]] || '#c9a227';
  }

  function buildWorlds() {
    var box = $('#wwWorlds');
    box.innerHTML = '';
    state.data.worlds.forEach(function (w) {
      var row = el('div', 'ww-world');
      row.dataset.code = w.code;
      var a = el('div', 'ww-ava');
      a.innerHTML = face(w, ringOf(w.code), 40);
      var txt = el('div');
      txt.innerHTML = '<b>' + w.player + '</b><span>' + w.set + ' · ' + w.best_pair +
        ' · power ' + w.power + '</span>';
      row.appendChild(a);
      row.appendChild(txt);
      box.appendChild(row);
    });
  }

  function buildTable() {
    var box = $('#wwTable');
    box.innerHTML = '';
    var gnums = [];
    state.data.standings.forEach(function (s) { if (gnums.indexOf(s.group) === -1) gnums.push(s.group); });
    gnums.sort();
    gnums.forEach(function (g) {
      var head = el('li', 'ww-group');
      head.innerHTML = '<span class="nm"><b>Group ' + g + '</b><span class="st">Top 4 advance · points</span></span>';
      box.appendChild(head);
      state.data.standings.filter(function (s) { return s.group === g; }).forEach(function (s) {
        var li = el('li');
        li.dataset.code = s.code;
        li.innerHTML = '<span class="pos">' + s.points + '</span>' +
          '<span class="nm">' + s.player + '<span class="st">' + s.set +
          ' · ' + s.points + ' pts</span></span>' +
          '<span class="pts">' + s.points + '</span>';
        box.appendChild(li);
      });
    });
  }

  function buildBracket() {
    var box = $('#wwBracket');
    var rounds = state.data.rounds;
    var html = '';
    function stageRow(label, ids) {
      if (!ids || !ids.length) return '';
      var h = '<div class="row"><b>' + label + '</b>';
      ids.forEach(function (id) {
        var m = state.data.matches.filter(function (x) { return x.id === id; })[0];
        if (m) h += '<div>' + m.a.name + ' vs ' + m.b.name + '</div>';
      });
      h += '</div>';
      return h;
    }
    html += stageRow('Round of 16', state.data.playoffs.r16);
    html += stageRow('Quarter-finals', state.data.playoffs.qf);
    html += stageRow('Semi-finals', state.data.playoffs.semis);
    var fids = state.data.playoffs.final;
    if (!Array.isArray(fids)) fids = fids == null ? [] : [fids];
    var finals = fids.map(function (id) {
      return state.data.matches.filter(function (x) { return x.id === id; })[0];
    }).filter(Boolean);
    html += '<div class="row"><b>Final</b>' + (finals.length ? finals.map(function (f) {
      return '<div>' + f.a.name + ' vs ' + f.b.name + '</div>';
    }).join('') : '<div>Final not played yet</div>') + '</div>';
    html += '<div class="row"><b>Champion</b><div>' + state.data.champion + '</div></div>';
    html += '<div class="row"><b>4 groups · round of 16</b><div>' +
      state.data.format + '</div></div>';
    box.innerHTML = html;
  }

  function label(m) {
    var stage = m.round === 'R16' ? 'Round of 16' : m.round === 'QF' ? 'Quarter-final' : m.round === 'SF' ? 'Semi-final' : m.round === 'F' ? 'Final' :
      ('Round ' + m.round + (m.group ? ' · Group ' + m.group : ''));
    return stage + ' · ' + m.a.world.toUpperCase() + ' vs ' + m.b.world.toUpperCase();
  }

  function buildMatches() {
    var sel = $('#wwMatch');
    if (!sel) return;
    sel.innerHTML = '';
    state.data.matches.forEach(function (m, i) {
      var o = el('option', null, label(m));
      o.value = i;
      sel.appendChild(o);
    });
    sel.value = '0';
  }

  function seriesScore(index) {
    var m = state.match;
    var a = 0, b = 0;
    if (!m || !m.games) return [0, 0];
    for (var i = 0; i < index && i < m.games.length; i++) {
      if (m.games[i].winner === m.a.name) a += 1; else b += 1;
    }
    return [a, b];
  }

  function renderVeto() {
    var m = state.match;
    var box = $('#wwVeto');
    if (!m || !box) return;
    var g = (m.games && (m.games[state.gameIndex] || m.games[0])) || {};
    var veto = g.veto || {};
    var sc = state.liveScore || [0, 0];
    var turnPill = '<span id="wwTurn">' + (state.turn ? 'Turn ' + state.turn : 'Turn \u2014') + '</span>';
    box.innerHTML = veto.a
      ? turnPill +
        '<span><b>' + m.a.name + '</b> bans ' + veto.a + '</span>' +
        '<span><b>' + m.b.name + '</b> bans ' + veto.b + '</span>' +
        '<span>Score ' + sc[0] + ' - ' + sc[1] + '</span>'
      : turnPill + '<span>Score ' + sc[0] + ' - ' + sc[1] + '</span>';
  }

  function setStage(m) {
    var A = $('#wwA'), B = $('#wwB');
    var wa = worldOf(m.a.world), wb = worldOf(m.b.world);
    $('.ww-ava', A).innerHTML = face(wa, ringOf(m.a.world), 132);
    $('.ww-ava', B).innerHTML = face(wb, ringOf(m.b.world), 132);
    var ex = $('#wwExplain');
    if (ex) { ex.hidden = true; ex.innerHTML = ''; }
    startGame(0);
    $('.ww-name b', A).textContent = m.a.name;
    $('.ww-name span', A).textContent = wa.set + ' · ' + m.a.pair;
    $('.ww-name b', B).textContent = m.b.name;
    $('.ww-name span', B).textContent = wb.set + ' · ' + m.b.pair;
    $('.ww-life span', A).textContent = '20';
    $('.ww-life span', B).textContent = '20';
    $('.ww-life', A).classList.remove('low');
    $('.ww-life', B).classList.remove('low');
    state.life = { a: 20, b: 20 };
    $('.ww-board', A).textContent = '0 creatures · 0 lands';
    $('.ww-board', B).textContent = '0 creatures · 0 lands';
    state.field = { a: [], b: [] };
    state.lands = { a: 0, b: 0 };
    state.bubbleAt = 0;
    $('#wwFieldA').innerHTML = '<span class="ww-field-tag">battlefield</span>';
    $('#wwFieldB').innerHTML = '<span class="ww-field-tag">battlefield</span>';
    $('#wwBubbleA').classList.remove('show');
    $('#wwBubbleB').classList.remove('show');
    state.attack = null;
    state.block = null;
    state.liveScore = [0, 0];
    renderVeto();
    var stageEl = $('#wwStageName');
    if (stageEl) stageEl.textContent = label(m);
    var qLog = $('#wwLog'); if (qLog) qLog.innerHTML = '';
    var qLine = $('#wwLine'); if (qLine) qLine.textContent = 'Press Play to start the broadcast.';
    var qWho = $('#wwWho'); if (qWho) qWho.textContent = 'Marta';
    var qRole = $('#wwRole'); if (qRole) qRole.textContent = 'play-by-play';
    var qBar = $('#wwBar'); if (qBar) qBar.style.width = '0%';
    state.index = 0;
  }

  function commandBox(side) {
    return document.getElementById('wwCommand' + String(side).toUpperCase());
  }

  function removeCommandLand(side) {
    var box = commandBox(side);
    if (!box) return;
    var l = box.querySelector('.ww-land');
    if (l) l.parentNode.removeChild(l);
  }

  function removeCommandHerald(side) {
    var box = commandBox(side);
    if (!box) return;
    var h = box.querySelector('.ww-herald');
    if (h) h.parentNode.removeChild(h);
  }

  function restoreCommandHerald(side) {
    var box = commandBox(side);
    if (!box || box.querySelector('.ww-herald')) return;
    var s = state.sides && state.sides[side];
    var herald = s && s.herald;
    var img = document.createElement('img');
    img.src = (herald && herald.img) || HERALD_IMG;
    img.alt = (herald && herald.name) || 'Herald of Eternal Dawn';
    img.title = img.alt;
    img.className = 'ww-herald';
    img.loading = 'lazy';
    var lands = box.querySelectorAll('.ww-land');
    if (lands.length) box.insertBefore(img, lands[lands.length - 1]);
    else box.appendChild(img);
  }

  function markLive() {
    var m = state.match;
    document.querySelectorAll('.ww-table li').forEach(function (li) {
      li.classList.toggle('live', li.dataset.code === m.a.world || li.dataset.code === m.b.world);
    });
  }

  function flashLife(node, cur, prev) {
    if (!node || cur === prev) return;
    var gain = cur > prev;
    node.classList.remove('life-gain', 'life-loss');
    var old = node.querySelector('.life-delta');
    if (old) old.remove();
    void node.offsetWidth;
    node.classList.add(gain ? 'life-gain' : 'life-loss');
    var d = el('span', 'life-delta ' + (gain ? 'gain' : 'loss'), (gain ? '+' : '') + (cur - prev));
    node.appendChild(d);
    setTimeout(function () {
      node.classList.remove('life-gain', 'life-loss');
      if (d.parentNode) d.parentNode.removeChild(d);
    }, 900);
  }

  function showLine(line) {
    var gm = /^Game (\d+)\./.exec(line.text || '');
    if (gm) startGame(Number(gm[1]) - 1);
    if (/^Turn\s+\d+/i.test(line.text || '')) {
      var tm = /^Turn\s+(\d+)/i.exec(line.text || '');
      state.turn = tm ? Number(tm[1]) : null;
      var turnEl = $('#wwTurn');
      if (turnEl) turnEl.textContent = 'Turn ' + state.turn;
      state.attack = null;
      state.block = null;
      state.animAtk = null;
      state.animBlk = null;
      // Creatures untap at the start of their controller's turn.
      if (line.turnOf && state.tapped) {
        var untapSide = sideOf(line.turnOf);
        state.tapped[untapSide] = {};
        // This player's lands untap at the start of their turn.
        state.tappedLands[untapSide] = {};
      }
      // +1/+1 until end of turn effects expire when the next turn begins.
      ['a', 'b'].forEach(function (sd) {
        var ss = state.sides && state.sides[sd];
        if (ss) ss.field.forEach(function (c) { c.tempP = 0; c.tempT = 0; });
      });
    }
    var qLine = $('#wwLine'); if (qLine) qLine.textContent = line.text;
    var qWho = $('#wwWho'); if (qWho) qWho.textContent = line.who;
    var qRole = $('#wwRole'); if (qRole) qRole.textContent = line.who === 'Marta' ? 'play-by-play' : 'colour';
    var qSub = $('.ww-sub'); if (qSub) qSub.classList.toggle('spicy', !!line.big);
    var qBar = $('#wwBar'); if (qBar) qBar.style.width = ((state.index + 1) / state.match.script.length * 100) + '%';
    var A = $('#wwA'), B = $('#wwB');
    var prevLife = state.life || { a: 20, b: 20 };
    if (line.life && (line.life[0] < prevLife.a || line.life[1] < prevLife.b)) sfx('damage');
    if (/^Turn\s+\d+/i.test(line.text || '')) sfx('turn');
    flashLife($('.ww-life', A), line.life[0], prevLife.a);
    flashLife($('.ww-life', B), line.life[1], prevLife.b);
    state.life = { a: line.life[0], b: line.life[1] };
    $('.ww-life span', A).textContent = line.life[0];
    $('.ww-life span', B).textContent = line.life[1];
    $('.ww-life', A).classList.toggle('low', line.life[0] <= 5);
    $('.ww-life', B).classList.toggle('low', line.life[1] <= 5);
    $('.ww-board', A).textContent = line.board[0] + (line.board[0] === 1 ? ' creature' : ' creatures') +
      ' · ' + state.lands.a + ' lands';
    $('.ww-board', B).textContent = line.board[1] + (line.board[1] === 1 ? ' creature' : ' creatures') +
      ' · ' + state.lands.b + ' lands';
    if (line.ev) applyEvent(line.ev, line);
    renderFields();
    renderHands();
    renderZones();
    if (state.index - state.bubbleAt > 9) {
      state.bubbleAt = state.index;
      bubble();
    }
    document.querySelectorAll('.ww-fighter').forEach(function (n) { n.classList.remove('turn'); });
    (line.who === 'Marta' ? A : B).classList.add('turn');
    var log = $('#wwLog');
    if (log) {
      var p = el('p', 'now');
      p.innerHTML = '<b>' + line.who + ':</b> ' + line.text;
      log.appendChild(p);
      log.querySelectorAll('p.now').forEach(function (n, i, all) {
        if (i < all.length - 1) n.classList.remove('now');
      });
      log.scrollTop = log.scrollHeight;
    }
    sfx(line.sfx);
  }

  /* ------------------------------------------------------- the board */
  function sideOf(name) {
    return state.match && name === state.match.a.name ? 'a' : 'b';
  }

  function nameOf(side) {
    return state.match ? (side === 'a' ? state.match.a.name : state.match.b.name) : side;
  }

  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }

  function shuffle(list, r) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list;
  }

  function setOf(code) {
    var list = (state.collections && state.collections.sets) || [];
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return list[i];
    return null;
  }

  function landCard(colour) {
    var L = LANDS[colour] || LANDS.W;
    return { name: L.name, type: 'Basic Land', cmc: 0, pt: '', text: '{T}: Add ' + L.glyph + '.', img: L.img, role: 'mana' };
  }

  function cardInfo(name, fallback) {
    var c = state.cardMap && state.cardMap[name];
    if (c) {
      if (fallback && fallback.img && fallback.img !== c.img) {
        var copy = {};
        for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) copy[k] = c[k];
        copy.img = fallback.img;
        return copy;
      }
      return c;
    }
    if (!fallback) return { name: name, type: '', cmc: null, pt: '', text: '', img: '' };
    return {
      name: name,
      type: fallback.pt ? 'Creature' : '',
      cmc: null,
      pt: fallback.pt || '',
      text: '',
      img: fallback.img || ''
    };
  }

  function mkCard(name, fallback) {
    state.uids += 1;
    return { kind: 'card', name: name, card: cardInfo(name, fallback), uid: state.uids,
      plus: 0, tempP: 0, tempT: 0 };
  }

  function mkLand(colour) {
    state.uids += 1;
    return { kind: 'land', colour: LANDS[colour] ? colour : 'W', uid: state.uids };
  }

  /* Deal a new game: build both decks from the set packs, shuffle with a fixed seed,
     deal seven cards. The board and the two hands start from this point. */
  function startGame(index) {
    var m = state.match;
    if (!m) return;
    var g = m.games[index] || m.games[0];
    if (!g) return;
    state.gameIndex = index;
    state.liveScore = seriesScore(index);
    state.turn = null;
    var GA = $('#wwA'), GB = $('#wwB');
    if (GA && GB && state.data && g.a && g.b) {
      var ewa = worldOf(g.a.world), ewb = worldOf(g.b.world);
      $('.ww-name span', GA).textContent = (ewa ? ewa.set : '') + ' · ' + g.a.pair;
      $('.ww-name span', GB).textContent = (ewb ? ewb.set : '') + ' · ' + g.b.pair;
    }
    renderVeto();
    state.sides = { a: null, b: null };
    state.seen = { a: {}, b: {} };
    state.seenHand = { a: {}, b: {} };
    state.tapped = { a: {}, b: {} };
    state.tappedLands = { a: {}, b: {} };
    state.attack = null;
    state.block = null;
    ['a', 'b'].forEach(function (side) {
      var info = g[side];
      var set = setOf(info.world);
      var deck = [];
      if (set) {
        info.pair.split('').forEach(function (c) {
          var pack = set.packs[c];
          if (!pack) return;
          pack.creatures.concat(pack.spells).forEach(function (card) { deck.push(mkCard(card.name, card)); });
        });
        info.pair.split('').forEach(function (c) {
          for (var i = 0; i < 8; i++) deck.push(mkLand(c));
        });
      }
      var herald = null, bestScore = -1;
      if (set) {
        info.pair.split('').forEach(function (c) {
          var pk = set.packs[c];
          if (!pk) return;
          (pk.creatures || []).forEach(function (card) {
            var parts = String(card.pt || '').split('/');
            var sc = (card.cmc || 0) * 2 + (Number(parts[0]) || 0) + (Number(parts[1]) || 0);
            if (sc > bestScore) { bestScore = sc; herald = card; }
          });
        });
      }
      shuffle(deck, makeRng(hashSeed(m.id + '#' + index + '#' + side)));
      var hand = deck.splice(0, 5);
      state.sides[side] = { hand: hand, lands: [], field: [], gy: 0, deck: deck, pair: info.pair, world: info.world,
        library: deck.length, graveyard: [], exile: [], command: [], mulligan: [], herald: herald };
    });
    var z = $('#wwZoom');
    if (z) z.hidden = true;
    clearTimeout(state.zoomTimer);
    renderFields();
    renderHands();
    renderZones();
    renderCommand('a');
    renderCommand('b');
  }

  function renderCommand(side) {
    var box = document.getElementById('wwCommand' + side.toUpperCase());
    if (!box) return;
    box.innerHTML = '';
    var s = state.sides && state.sides[side];
    var pair = (s && s.pair) || 'WU';
    var cols = pair.split('').filter(function (c) { return LANDS[c]; });
    while (cols.length < 2) cols.push(cols.length ? 'U' : 'W');
    box.appendChild(landTile(cols[0]));
    var herald = s && s.herald;
    var h = document.createElement('img');
    h.src = (herald && herald.img) || HERALD_IMG;
    h.alt = (herald && herald.name) || 'Herald of Eternal Dawn';
    h.title = h.alt;
    h.className = 'ww-herald'; h.loading = 'lazy';
    box.appendChild(h);
    box.appendChild(landTile(cols[1]));
  }

  function takeFromHand(side, name) {
    var hand = state.sides[side] && state.sides[side].hand;
    if (!hand) return;
    for (var i = 0; i < hand.length; i++) {
      if (hand[i].kind === 'card' && hand[i].name === name) { hand.splice(i, 1); return; }
    }
  }

  function takeLandFromHand(side, fallbackColour, wantedColour) {
    var hand = state.sides[side] && state.sides[side].hand;
    if (hand) {
      for (var i = 0; i < hand.length; i++) {
        if (hand[i].kind === 'land' && (!wantedColour || hand[i].colour === wantedColour)) {
          var c = hand[i].colour; hand.splice(i, 1); return c;
        }
      }
    }
    return fallbackColour;
  }

  function ptOf(c) {
    var base = (c.card && c.card.pt) || '';
    var m = /^(\d+)\s*\/\s*(\d+)$/.exec(String(base).trim());
    if (!m) return base;
    var plus = Number(c.plus || 0), tp = Number(c.tempP || 0), tt = Number(c.tempT || 0);
    return Math.max(0, Number(m[1]) + plus + tp) + '/' + Math.max(0, Number(m[2]) + plus + tt);
  }

  function cardNode(c, tapped) {
    var n = el('div', 'ww-card' + (tapped ? ' tapped' : ''));
    n.dataset.name = c.name;
    var img = (c.card && c.card.img) || '';
    var info = c.card || {};
    var pt = ptOf(c);
    var plus = Number(c.plus || 0), tp = Number(c.tempP || 0), tt = Number(c.tempT || 0);
    function sgn(v) { return (v >= 0 ? '+' : '') + v; }
    var bump = '';
    var baseM = /^(\d+)\s*\/\s*(\d+)$/.exec(String(info.pt || '').trim());
    if (baseM && (plus || tp || tt)) {
      var bp = Number(baseM[1]), bt = Number(baseM[2]);
      var ap = bp + plus + tp, at = bt + plus + tt;
      if (ap > bp || at > bt) bump = ' buffed';
      else if (ap < bp || at < bt) bump = ' debuffed';
    }
    var ctrHtml = '';
    if (plus) {
      ctrHtml += '<span class="ww-counter">' + (plus > 0 ? '+1/+1' : '-1/-1') +
        (Math.abs(plus) > 1 ? ' ×' + Math.abs(plus) : '') + '</span>';
    }
    if (tp || tt) {
      ctrHtml += '<span class="ww-temp">' + sgn(tp) + '/' + sgn(tt) + '</span>';
    }
    var art = img
      ? '<img src="' + img + '" alt="' + c.name + '" loading="lazy">'
      : '<span class="ww-card-fallback">' + c.name + '</span>';
    var type = (info.type || '').split(' — ')[0];
    var extras = [];
    if (plus) extras.push((plus > 0 ? '+1/+1' : '-1/-1') + ' counter' +
      (Math.abs(plus) > 1 ? ' ×' + Math.abs(plus) : ''));
    if (tp || tt) extras.push(sgn(tp) + '/' + sgn(tt) + ' until end of turn');
    n.title = c.name + (type ? ' · ' + type : '') + (info.cmc != null ? ' · mana value ' + info.cmc : '') +
      (pt ? ' · ' + pt : '') + (extras.length ? ' · ' + extras.join(' · ') : '');
    var text = info.text || '';
    var tags = [];
    KEYWORDS.forEach(function (k) {
      if (tags.length < 4 && new RegExp('\b' + k[0] + '\b', 'i').test(text)) tags.push(k);
    });
    var tagHtml = tags.length
      ? '<span class="ww-tags">' + tags.map(function (k) {
          return '<span class="ww-tag kw-' + k[1] + '">' + k[0] + '</span>';
        }).join('') + '</span>'
      : '';
    n.innerHTML = art + (pt ? '<span class="ww-pt' + bump + '">' + pt + '</span>' : '') +
      ctrHtml + tagHtml;
    return n;
  }

  function landTile(colour) {
    var L = LANDS[colour] || LANDS.W;
    var n = el('div', 'ww-land');
    n.style.setProperty('--land-bg', L.bg);
    n.style.setProperty('--land-ink', L.ink);
    n.title = L.name;
    n.innerHTML = '<img src="' + L.img + '" alt="' + L.name + '" loading="lazy">';
    return n;
  }

  function renderFields() {
    ['a', 'b'].forEach(function (side) {
      var box = $('#wwField' + side.toUpperCase());
      if (!box) return;
      box.innerHTML = '<span class="ww-field-tag">' + nameOf(side) + ' · battlefield</span>';
      var s = state.sides[side];
      if (!s) return;
      var lanes = el('div', 'ww-lanes');
      var laneLands = el('div', 'ww-lane ww-lane-lands');
      var laneCreatures = el('div', 'ww-lane ww-lane-creatures');
      var laneOthers = el('div', 'ww-lane ww-lane-others');
      var rowLands = el('div', 'ww-lane-row');
      var rowCreatures = el('div', 'ww-lane-row');
      var rowOthers = el('div', 'ww-lane-row');
      laneLands.appendChild(rowLands);
      laneCreatures.appendChild(rowCreatures);
      laneOthers.appendChild(rowOthers);
      lanes.appendChild(laneLands);
      lanes.appendChild(laneCreatures);
      lanes.appendChild(laneOthers);
      box.appendChild(lanes);
      var groups = [], seen = {};
      s.lands.forEach(function (colour) {
        if (seen[colour] === undefined) { seen[colour] = groups.length; groups.push({ colour: colour, n: 0 }); }
        groups[seen[colour]].n += 1;
      });
      var landTaps = (state.tappedLands && state.tappedLands[side]) || {};
      groups.forEach(function (g) {
        var stack = el('div', 'ww-land-stack');
        var tappedCount = Math.min(g.n, landTaps[g.colour] || 0);
        for (var i = 0; i < g.n; i++) {
          var tile = landTile(g.colour);
          if (i < tappedCount) tile.classList.add('tapped');
          stack.appendChild(tile);
        }
        rowLands.appendChild(stack);
      });
      var creatureIdx = 0;
      var tapped = {};
      var taps = (state.tapped && state.tapped[side]) || {};
      for (var tn in taps) if (Object.prototype.hasOwnProperty.call(taps, tn)) tapped[tn] = taps[tn];
      var atkNames = {}, blkNames = {};
      if (state.attack && state.attack.side === side) {
        (state.attack.names || []).forEach(function (nm) { atkNames[nm] = (atkNames[nm] || 0) + 1; });
      }
      if (state.block && state.block.side === side) {
        (state.block.names || []).forEach(function (nm) { blkNames[nm] = (blkNames[nm] || 0) + 1; });
      }
      s.field.forEach(function (c) {
        var isTapped = false;
        if (tapped[c.name] > 0) { isTapped = true; tapped[c.name] -= 1; }
        var n = cardNode(c, isTapped);
        if (!state.seen[side][c.uid]) { state.seen[side][c.uid] = true; n.classList.add('enter'); }
        var type = (c.card && c.card.type) || '';
        var other = /enchant|artifact|planeswalker|permanent/i.test(type) && !/creature/i.test(type);
        if (!other) {
          var isAtk = atkNames[c.name] > 0;
          if (isAtk) {
            atkNames[c.name] -= 1;
            n.classList.add('atk');
            if (state.animAtk && state.animAtk.side === side) n.classList.add('atk-move');
          }
          var isBlk = blkNames[c.name] > 0;
          if (isBlk) {
            blkNames[c.name] -= 1;
            n.classList.add('blk');
            if (state.animBlk && state.animBlk.side === side) n.classList.add('blk-move');
          }
          creatureIdx += 1;
        }
        if (other) rowOthers.appendChild(n);
        else rowCreatures.appendChild(n);
      });
      layoutField(box, side);
    });
    state.animAtk = null;
    state.animBlk = null;
  }

  /* --------------------------------------------------- board layout
     One row per lane, like board_big_v24: if the cards do not fit at full
     size, they overlap (the last one stays whole); the row scales only as
     a last resort. Card sizes come from the field height, not fixed px. */
  var CARD_RATIO = 745 / 1040;

  function fieldBoxSize(box) {
    var cs = getComputedStyle(box);
    return {
      w: box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      h: box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
    };
  }

  function rowNatural(cards, cw, ch, gap) {
    var total = 0;
    for (var i = 0; i < cards.length; i++) {
      total += cards[i].classList.contains('tapped') ? ch : cw;
    }
    return total + gap * Math.max(0, cards.length - 1);
  }

  function layoutRow(row, cards, avail, cw, ch, gap) {
    if (!row) return 0;
    var n = cards.length;
    row.classList.remove('stacked');
    row.style.transform = '';
    if (!n) {
      row.style.width = '0px';
      row.style.height = '0px';
      return 0;
    }
    var widths = [], i;
    for (i = 0; i < n; i++) widths.push(cards[i].classList.contains('tapped') ? ch : cw);
    var natural = rowNatural(cards, cw, ch, gap);
    var f = 1, useGap = gap, used = natural;
    if (natural > avail && n > 1 && avail > 0) {
      var sumPrev = 0;
      for (i = 0; i < n - 1; i++) sumPrev += widths[i];
      f = (avail - widths[n - 1]) / sumPrev;
      useGap = 0;
      if (f < 0.24) f = 0.24;
      used = widths[n - 1] + sumPrev * f;
      row.classList.add('stacked');
    }
    var x = 0;
    for (i = 0; i < n; i++) {
      var c = cards[i];
      var isTapped = widths[i] === ch && ch !== cw;
      c.style.position = 'absolute';
      c.style.top = '0px';
      c.style.left = Math.round(x + (isTapped ? (ch - cw) / 2 : 0)) + 'px';
      c.style.width = cw + 'px';
      c.style.height = ch + 'px';
      c.style.margin = '0';
      c.style.zIndex = String(i + 1);
      if (i < n - 1) x += widths[i] * f + useGap;
    }
    row.style.width = Math.round(used) + 'px';
    row.style.height = Math.round(ch) + 'px';
    if (used > avail && avail > 0) {
      row.style.transform = 'scale(' + (avail / used).toFixed(4) + ')';
    }
    return used;
  }

  function layoutField(box, side) {
    if (!box) return;
    var inner = fieldBoxSize(box);
    var W = inner.w, H = inner.h;
    if (W < 20 || H < 20) return;
    var cw = Math.floor(Math.min(H * CARD_RATIO, 240));
    if (cw < 60) cw = Math.max(40, Math.floor(H * CARD_RATIO));
    var ch = Math.floor(cw / CARD_RATIO);
    box.style.setProperty('--cw', cw + 'px');
    box.style.setProperty('--ch', ch + 'px');
    var lanes = box.querySelector('.ww-lanes');
    if (!lanes) return;
    var laneLands = lanes.querySelector('.ww-lane-lands');
    var laneCreatures = lanes.querySelector('.ww-lane-creatures');
    var laneOthers = lanes.querySelector('.ww-lane-others');
    var rowLands = laneLands && laneLands.querySelector('.ww-lane-row');
    var rowCreatures = laneCreatures && laneCreatures.querySelector('.ww-lane-row');
    var rowOthers = laneOthers && laneOthers.querySelector('.ww-lane-row');
    var gap = 8;

    /* Basic lands: a vertical stack per colour. Spent lands are rotated
       and stay at the back of their stack. */
    var stacks = rowLands ? [].slice.call(rowLands.children) : [];
    var lw = Math.round(cw * 0.78), lh = Math.round(lw / CARD_RATIO);
    function stackWidth(st, w, h) {
      return st.querySelector('.ww-land.tapped') ? h + 4 : w;
    }
    if (stacks.length) {
      var budget = Math.max(40, W * 0.42 - gap * (stacks.length - 1));
      var total = 0, i;
      for (i = 0; i < stacks.length; i++) total += stackWidth(stacks[i], lw, lh);
      if (total > budget) {
        lw = Math.max(40, Math.floor(lw * budget / total));
        lh = Math.round(lw / CARD_RATIO);
        total = 0;
        for (i = 0; i < stacks.length; i++) total += stackWidth(stacks[i], lw, lh);
        if (total > budget) {
          lw = Math.max(34, Math.floor(lw * budget / total));
          lh = Math.round(lw / CARD_RATIO);
        }
      }
      box.style.setProperty('--lw', lw + 'px');
      box.style.setProperty('--lh', lh + 'px');
      stacks.forEach(function (st) {
        var tiles = [].slice.call(st.children), n = tiles.length;
        var anyTap = !!st.querySelector('.ww-land.tapped');
        var sw = anyTap ? lh + 4 : lw;
        var step = n > 1 ? Math.max(0, Math.min(lh * 0.22, (H - lh) / (n - 1))) : 0;
        st.style.width = sw + 'px';
        st.style.height = Math.round(lh + step * (n - 1)) + 'px';
        for (var j = 0; j < n; j++) {
          var tile = tiles[j];
          tile.style.left = Math.round((sw - lw) / 2) + 'px';
          tile.style.top = Math.round(j * step) + 'px';
          tile.style.width = lw + 'px';
          tile.style.height = lh + 'px';
          tile.style.zIndex = String(j + 1);
        }
      });
    }
    var landW = 0;
    for (var s = 0; s < stacks.length; s++) landW += parseFloat(stacks[s].style.width) || 0;
    if (stacks.length > 1) landW += gap * (stacks.length - 1);

    var otherCards = rowOthers ? [].slice.call(rowOthers.children) : [];
    var creatureCards = rowCreatures ? [].slice.call(rowCreatures.children) : [];
    if (laneLands) laneLands.style.display = stacks.length ? '' : 'none';
    if (laneOthers) laneOthers.style.display = otherCards.length ? '' : 'none';
    if (laneCreatures) laneCreatures.style.display = creatureCards.length ? '' : 'none';

    /* Other permanents: at most 26% of the width; they overlap if needed. */
    var availO = 0;
    if (otherCards.length) {
      availO = Math.min(rowNatural(otherCards, cw, ch, gap), W * 0.26);
      if (laneOthers) laneOthers.style.width = Math.ceil(availO) + 'px';
    }
    var othersW = layoutRow(rowOthers, otherCards, availO, cw, ch, gap);
    if (othersW > availO) othersW = availO;

    /* Creatures take every pixel left by the lands and other permanents. */
    var availC = W;
    if (landW > 0) availC -= landW + gap;
    if (othersW > 0) availC -= othersW + gap;
    if (availC < 1) availC = 1;
    layoutRow(rowCreatures, creatureCards, availC, cw, ch, gap);
  }

  /* Hands: overlapping fan that always fits the free width of the seat.
     The hand count is a separate, fixed plaque (it never scrolls away). */
  function layoutHand(side) {
    var box = $('#wwHand' + side.toUpperCase());
    if (!box) return;
    var sideBox = box.parentNode;
    var hw = Math.round(Math.max(50, Math.min(window.innerHeight * 0.076, 82)));
    sideBox.style.setProperty('--hw', hw + 'px');
    var cards = box.children, n = cards.length;
    var avail = box.clientWidth;
    box.scrollLeft = 0;
    if (!avail) return;
    var cw = hw, step = 0;
    if (n > 1) {
      step = Math.min(cw * 0.72, (avail - cw) / (n - 1));
      if (step < 9) {
        cw = Math.max(30, Math.floor(avail - 9 * (n - 1)));
        sideBox.style.setProperty('--hw', cw + 'px');
        step = Math.min(cw * 0.72, Math.max(5, (avail - cw) / (n - 1)));
      }
    }
    for (var i = 0; i < n; i++) {
      cards[i].style.marginLeft = (i ? (step - cw) : 0) + 'px';
      cards[i].style.zIndex = String(i + 1);
    }
  }

  function layoutBoard() {
    if (!state.sides) return;
    ['a', 'b'].forEach(function (side) {
      layoutField($('#wwField' + side.toUpperCase()), side);
      layoutHand(side);
    });
  }

  var layoutQueued = false;
  function queueLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(function () {
      layoutQueued = false;
      layoutBoard();
    });
  }

  function handNode(c) {
    if (c.kind === 'land') {
      var L = LANDS[c.colour] || LANDS.W;
      var tile = el('div', 'ww-hcard land');
      tile.style.setProperty('--land-bg', L.bg);
      tile.style.setProperty('--land-ink', L.ink);
      tile.title = L.name;
      tile.innerHTML = '<img src="' + L.img + '" alt="' + L.name + '" loading="lazy">';
      return tile;
    }
    var n = el('div', 'ww-hcard');
    n.dataset.name = c.name;
    var img = (c.card && c.card.img) || '';
    n.title = c.name;
    n.innerHTML = img
      ? '<img src="' + img + '" alt="' + c.name + '" loading="lazy">'
      : '<span class="ww-card-fallback">' + c.name + '</span>';
    return n;
  }

  function renderHands() {
    ['a', 'b'].forEach(function (side) {
      var box = $('#wwHand' + side.toUpperCase());
      var count = $('#wwHandCount' + side.toUpperCase());
      if (!box) return;
      box.innerHTML = '';
      var s = state.sides[side];
      var n = s ? s.hand.length : 0;
      if (count) count.textContent = String(n);
      if (!s) { layoutHand(side); return; }
      s.hand.forEach(function (c) {
        var node = handNode(c);
        if (!state.seenHand[side][c.uid]) { state.seenHand[side][c.uid] = true; node.classList.add('enter'); }
        box.appendChild(node);
      });
      layoutHand(side);
    });
  }

  function renderZones() {
    ['a', 'b'].forEach(function (side) {
      var s = state.sides[side];
      if (!s) return;
      var lib = document.getElementById('wwLibCount' + side.toUpperCase());
      if (lib) lib.textContent = String(s.library);
      var gy = document.getElementById('wwGyCount' + side.toUpperCase());
      if (gy) gy.textContent = String(s.graveyard.length);
      var ex = document.getElementById('wwExCount' + side.toUpperCase());
      if (ex) ex.textContent = String(s.exile.length);
      var gyBox = document.getElementById('wwGy' + side.toUpperCase());
      if (gyBox) {
        gyBox.innerHTML = '';
        gyBox.classList.remove('empty');
        var top = s.graveyard.length ? s.graveyard[s.graveyard.length - 1] : null;
        if (top && top.img) {
          var img = document.createElement('img');
          img.src = top.img; img.alt = top.name; img.loading = 'lazy';
          gyBox.appendChild(img);
        } else {
          gyBox.classList.add('empty');
        }
      }
      var exBox = document.getElementById('wwEx' + side.toUpperCase());
      if (exBox) {
        exBox.innerHTML = '';
        exBox.classList.remove('empty');
        var top2 = s.exile.length ? s.exile[s.exile.length - 1] : null;
        if (top2 && top2.img) {
          var img2 = document.createElement('img');
          img2.src = top2.img; img2.alt = top2.name; img2.loading = 'lazy';
          exBox.appendChild(img2);
        } else {
          exBox.classList.add('empty');
        }
      }
      var myCount = document.getElementById('wwMyCount' + side.toUpperCase());
      if (myCount) myCount.textContent = String(s.mulligan.length);
      var myBox = document.getElementById('wwMy' + side.toUpperCase());
      if (myBox) {
        myBox.innerHTML = '';
        myBox.classList.remove('empty');
        var top4 = s.mulligan.length ? s.mulligan[s.mulligan.length - 1] : null;
        if (top4 && top4.img) {
          var img4 = document.createElement('img');
          img4.src = top4.img; img4.alt = top4.name; img4.loading = 'lazy';
          myBox.appendChild(img4);
        } else {
          myBox.classList.add('empty');
        }
      }
      var cmdCount = document.getElementById('wwCmdCount' + side.toUpperCase());
      if (cmdCount) cmdCount.textContent = String(s.command.length);
      var cmdBox = document.getElementById('wwCmd' + side.toUpperCase());
      if (cmdBox) {
        cmdBox.innerHTML = '';
        cmdBox.classList.remove('empty');
        var top3 = s.command.length ? s.command[s.command.length - 1] : null;
        if (top3 && top3.img) {
          var img3 = document.createElement('img');
          img3.src = top3.img; img3.alt = top3.name; img3.loading = 'lazy';
          cmdBox.appendChild(img3);
        } else {
          cmdBox.classList.add('empty');
        }
      }
    });
  }


  function spawnFieldMark(side, cls, html) {
    var f = $('#wwField' + side);
    if (!f) return;
    var d = el('div', cls);
    if (html) d.innerHTML = html;
    f.appendChild(d);
    setTimeout(function () { d.remove(); }, 950);
  }

  function applyBuffs(side, buffs) {
    var s = state.sides[side];
    if (!s || !buffs || !buffs.length) return;
    var used = {};
    buffs.forEach(function (b) {
      var seen = used[b.target] || 0, match = null, idx = 0;
      for (var i = 0; i < s.field.length; i++) {
        if (s.field[i].name === b.target) {
          if (idx === seen) { match = s.field[i]; break; }
          idx += 1;
        }
      }
      used[b.target] = seen + 1;
      if (match) {
        match.tempP = Number(match.tempP || 0) + Number(b.pow || 0);
        match.tempT = Number(match.tempT || 0) + Number(b.tou || 0);
      }
    });
  }

  function applyPumpEvent(ev, side) {
    var s = state.sides[side];
    if (!s) return;
    var targets = (ev.targets && ev.targets.length) ? ev.targets : (ev.target ? [ev.target] : []);
    var used = {};
    targets.forEach(function (nm) {
      var seen = used[nm] || 0, match = null, idx = 0;
      for (var i = 0; i < s.field.length; i++) {
        if (s.field[i].name === nm) {
          if (idx === seen) { match = s.field[i]; break; }
          idx += 1;
        }
      }
      used[nm] = seen + 1;
      if (!match) return;
      if (ev.permanent) {
        if (typeof ev.ctr === 'number' && targets.length === 1) match.plus = ev.ctr;
        else match.plus = Number(match.plus || 0) + Number(ev.pow || 0);
      } else {
        match.tempP = Number(match.tempP || 0) + Number(ev.pow || 0);
        match.tempT = Number(match.tempT || 0) + Number(ev.tou || 0);
      }
    });
  }

  function applyEvent(ev, line) {
    var side = sideOf(ev.who);
    var s = state.sides[side];
    if (!s) return;
    if (ev.buffs && ev.buffs.length) applyBuffs(side, ev.buffs);
    if (ev.k === 'pump') applyPumpEvent(ev, side);
    if (ev.taps && state.tappedLands) {
      ev.taps.forEach(function (tp) {
        var ts = sideOf(tp.who);
        (tp.colors || []).forEach(function (col) {
          state.tappedLands[ts][col] = (state.tappedLands[ts][col] || 0) + 1;
        });
      });
    }
    if (ev.k === 'mulligan' && ev.card) {
      for (var k = 0; k < s.hand.length; k++) {
        if (s.hand[k].kind === 'card' && s.hand[k].name === ev.card) { s.hand.splice(k, 1); break; }
      }
      s.mulligan.push(cardInfo(ev.card, ev));
    } else if (ev.k === 'land') {
      var pair = s.pair || 'W';
      var fallback = ev.color && LANDS[ev.color] ? ev.color : pair.charAt(s.lands.length % pair.length);
      var colour = takeLandFromHand(side, fallback, ev.color);
      s.lands.push(colour);
      state.lands[side] = s.lands.length;
      if (ev.cmd) removeCommandLand(side);
      var lc = landCard(colour);
      explainCard(lc, { k: 'land' }, line, side);
    } else if (ev.k === 'creature' && ev.card) {
      takeFromHand(side, ev.card);
      var c = mkCard(ev.card, ev);
      c.plus = Number(ev.ctr || 0) || 0;
      c.tempP = 0; c.tempT = 0;
      s.field.push(c);
      state.field[side].push(ev.card);
      if (ev.herald) removeCommandHerald(side);
      explainCard(c.card, ev, line, side);
      firstPlayZoom(c.card, ev, line, side);
    } else if (ev.k === 'draw' && ev.card) {
      s.hand.unshift(mkCard(ev.card, ev));
      if (s.library > 0) s.library -= 1;
    } else if (ev.k === 'burn' || ev.k === 'pump' || ev.k === 'utility') {
      if (ev.card) takeFromHand(side, ev.card);
      s.gy += 1;
      if (s.command.length) s.graveyard = s.graveyard.concat(s.command.splice(0));
      s.command.push(cardInfo(ev.card, ev));
      explainCard(cardInfo(ev.card, ev), ev, line, side);
      firstPlayZoom(cardInfo(ev.card, ev), ev, line, side);
    } else if (ev.k === 'remove') {
      if (ev.card) takeFromHand(side, ev.card);
      s.gy += 1;
      if (s.command.length) s.graveyard = s.graveyard.concat(s.command.splice(0));
      s.command.push(cardInfo(ev.card, ev));
      var other = side === 'a' ? 'b' : 'a';
      var so = state.sides[other];
      if (so && ev.target) {
        for (var i = 0; i < so.field.length; i++) {
          if (so.field[i].name === ev.target) { so.field.splice(i, 1); so.gy += 1; break; }
        }
        if (state.tapped && state.tapped[other] && state.tapped[other][ev.target] > 0) {
          state.tapped[other][ev.target] -= 1;
        }
        if (ev.cmd) restoreCommandHerald(other);
        else so.exile.push(cardInfo(ev.target, { img: ev.timg }));
      }
      explainCard(cardInfo(ev.card, ev), ev, line, side);
      firstPlayZoom(cardInfo(ev.card, ev), ev, line, side);
    } else if (ev.k === 'bounce' && ev.card) {
      if (ev.foe) {
        var bo = state.sides[side === 'a' ? 'b' : 'a'];
        takeFromHand(side, ev.card);
        s.gy += 1;
        for (var fi = 0; bo && fi < bo.field.length; fi++) {
          if (bo.field[fi].name === ev.target) { bo.field.splice(fi, 1); bo.hand.unshift(cardInfo(ev.target, { img: ev.timg })); break; }
        }
      } else {
      var bOnField = s.field.some(function (x) { return x.name === ev.card; });
      if (!bOnField) {
        takeFromHand(side, ev.card);
        s.gy += 1;
        if (s.command.length) s.graveyard = s.graveyard.concat(s.command.splice(0));
        s.command.push(cardInfo(ev.card, ev));
      }
      if (ev.target) {
        for (var bi = 0; bi < s.field.length; bi++) {
          if (s.field[bi].name === ev.target) { s.field.splice(bi, 1); if (!ev.cmd) s.hand.unshift(cardInfo(ev.target, { img: ev.timg })); break; }
        }
        if (state.tapped && state.tapped[side] && state.tapped[side][ev.target] > 0) {
          state.tapped[side][ev.target] -= 1;
        }
        if (ev.cmd) restoreCommandHerald(side);
      }
      }
      explainCard(cardInfo(ev.card, ev), ev, line, side);
      firstPlayZoom(cardInfo(ev.card, ev), ev, line, side);
    } else if (ev.k === 'remove_perm' && ev.card) {
      var pOnField = s.field.some(function (x) { return x.name === ev.card; });
      if (!pOnField) {
        takeFromHand(side, ev.card);
        s.gy += 1;
        if (s.command.length) s.graveyard = s.graveyard.concat(s.command.splice(0));
        s.command.push(cardInfo(ev.card, ev));
      }
      var otherP = side === 'a' ? 'b' : 'a';
      var sop = state.sides[otherP];
      if (sop && ev.target) {
        for (var pi = 0; pi < sop.field.length; pi++) {
          if (sop.field[pi].name === ev.target) { sop.field.splice(pi, 1); sop.gy += 1; break; }
        }
        sop.exile.push(cardInfo(ev.target, { img: ev.timg }));
      }
      explainCard(cardInfo(ev.card, ev), ev, line, side);
      firstPlayZoom(cardInfo(ev.card, ev), ev, line, side);
    } else if (ev.k === 'die' && ev.card) {
      sfx('die');
      for (var j = 0; j < s.field.length; j++) {
        if (s.field[j].name === ev.card) {
          s.field.splice(j, 1); s.gy += 1;
          if (ev.cmd) restoreCommandHerald(side);
          else s.graveyard.push(cardInfo(ev.card, ev));
          break;
        }
      }
      if (state.tapped && state.tapped[side] && state.tapped[side][ev.card] > 0) {
        state.tapped[side][ev.card] -= 1;
      }
    } else if (ev.k === 'counter') {
      if (ev.card) takeFromHand(side, ev.card);
      if (ev.target) takeFromHand(side === 'a' ? 'b' : 'a', ev.target);
      s.gy += 1;
      if (s.command.length) s.graveyard = s.graveyard.concat(s.command.splice(0));
      s.command.push(cardInfo(ev.card, ev));
      explainCard(cardInfo(ev.card, ev), ev, line, side);
      firstPlayZoom(cardInfo(ev.card, ev), ev, line, side);
    } else if (ev.k === 'attack') {
      sfx('attack');
      state.attack = { side: side, n: ev.n || 1, names: ev.attackers || [] };
      state.animAtk = { side: side, n: ev.n || 1 };
      state.block = null;
      state.animBlk = null;
      if (!state.tapped) state.tapped = { a: {}, b: {} };
      (ev.tapped || []).forEach(function (nm) {
        state.tapped[side][nm] = (state.tapped[side][nm] || 0) + 1;
      });
      var foe = side === 'a' ? 'B' : 'A';
      var f = $('#wwField' + foe);
      if (f) {
        f.classList.add('shake');
        setTimeout(function () { f.classList.remove('shake'); }, 340);
      }
    } else if (ev.k === 'blocks') {
      sfx('block');
      state.block = { side: side, n: ev.n || 1, names: ev.blockers || [] };
      state.animBlk = { side: side, n: ev.n || 1 };
    }
  }

  function explainCard(card, ev, line, side) {
    var box = $('#wwExplain');
    if (!box || !card) return;
    var info = card.type || card.cmc != null || card.text || card.pt ? card : cardInfo(card.name, ev);
    var type = info.type || (ev.k === 'creature' ? 'Creature' : 'Spell');
    var who = (line && line.who) || 'Marta';
    var act;
    if (ev.k === 'creature') {
      act = nameOf(side) + ' puts it on the battlefield' + (info.pt ? ' as a ' + info.pt + ' creature.' : '.');
    } else if (ev.k === 'burn') {
      act = nameOf(side) + ' casts it for ' + (ev.dmg || 0) + ' damage' + (ev.target ? ' on ' + ev.target : ' on the opponent') + '.';
    } else if (ev.k === 'remove') {
      act = nameOf(side) + ' casts it to remove ' + (ev.target || 'a creature') + '.';
    } else if (ev.k === 'bounce') {
      act = nameOf(side) + ' casts it, returning ' + (ev.target || 'a creature') + ' to hand.';
    } else if (ev.k === 'remove_perm') {
      act = nameOf(side) + ' casts it, destroying ' + (ev.target || 'a permanent') + '.';
    } else if (ev.k === 'pump') {
      var tg = (ev.targets && ev.targets.length) ? ev.targets.join(' and ') : (ev.target || 'a creature');
      if (ev.permanent) {
        var n = Number(ev.pow || 1);
        act = nameOf(side) + ' puts ' + (n > 1 ? n + ' +1/+1 counters' : 'a +1/+1 counter') + ' on ' + tg + '.';
      } else if (ev.pow) {
        act = 'It gives ' + tg + ' +' + ev.pow + '/+' + ev.tou + ' until end of turn.';
      } else {
        act = nameOf(side) + ' casts it to boost ' + tg + '.';
      }
    } else {
      act = nameOf(side) + ' casts it.';
    }
    if (ev.k === 'land') act = nameOf(side) + ' plays a land.';
    var meta = [type];
    if (info.cmc != null && info.cmc !== '') meta.push('mana value ' + info.cmc);
    if (info.pt) meta.push(info.pt);
    var text = summarizeCardText(info.text || '');
    var img = info.img || ev.img || '';
    box.innerHTML =
      '<div class="ww-ex-card">' + (img ? '<img src="' + img + '" alt="' + card.name + '">' : '') + '</div>' +
      '<div class="ww-ex-body">' +
      '<div class="ww-ex-kick">Card check · ' + who + '</div>' +
      '<h3>' + card.name + '</h3>' +
      '<p class="ww-ex-meta">' + meta.join(' · ') + '</p>' +
      '<p class="ww-ex-act">' + act + '</p>' +
      (text ? '<p class="ww-ex-text">' + text + '</p>' : '') +
      (line && line.text ? '<p class="ww-ex-say"><b>' + who + ':</b> “' + line.text + '”</p>' : '') +
      '</div>';
    box.hidden = false;
    box.classList.remove('flash');
    void box.offsetWidth;
    box.classList.add('flash');
    if (ev && ev.k) {
      if (ev.k === 'burn') sfx('zap');
      else if (ev.k === 'remove') sfx('crack');
      else if (ev.k === 'counter') sfx('cast');
      else if (ev.k === 'land') sfx('land');
      else if (ev.k === 'creature') sfx('creature');
      else if (ev.k === 'pump' || ev.k === 'utility') sfx('cast');
    }
    if (ev && ev.k && ev.k !== 'land') updateAnalysis(card, ev, line);
  }

  var KEYWORD_HELP = {
    flying: 'Flying: only creatures with flying or reach can block it.',
    reach: 'Reach: it can block creatures with flying.',
    vigilance: 'Vigilance: it does not tap when it attacks.',
    haste: 'Haste: it can attack or use tap abilities the turn it enters.',
    trample: 'Trample: excess combat damage goes to the defending player.',
    deathtouch: 'Deathtouch: any amount of its damage destroys the creature.',
    lifelink: 'Lifelink: its damage also gains its controller that much life.',
    'first strike': 'First strike: it deals combat damage before creatures without first strike.',
    'double strike': 'Double strike: it deals combat damage in both damage steps.',
    menace: 'Menace: it can only be blocked by two or more creatures.',
    defender: 'Defender: it can block, but it cannot attack.',
    flash: 'Flash: it can be cast at any time, as if it were an instant.',
    hexproof: 'Hexproof: opponents cannot target it with spells or abilities.',
    indestructible: 'Indestructible: damage and destroy effects do not destroy it.',
    ward: 'Ward: a spell or ability that targets it is countered unless its controller pays the ward cost.',
    protection: 'Protection: it cannot be blocked, targeted, enchanted or damaged by that quality.',
    prowess: 'Prowess: it gets +1/+1 until end of turn whenever you cast a noncreature spell.'
  };
  var ACTION_HELP = [
    [/\bsurveil\b/i, 'Surveil: look at the top card of your library; you may put it into your graveyard.'],
    [/\bscry\b/i, 'Scry: look at the top cards of your library; put any number on the bottom and the rest back on top.'],
    [/\bmill\b/i, 'Mill: put that many cards from the top of a library into the graveyard.'],
    [/\bfight\b/i, 'Fight: the two creatures deal damage to each other equal to their power.'],
    [/\bcounter target\b/i, 'Counter: stop that spell; it goes to the graveyard and does nothing.'],
    [/\bcreate\b[^.]*\btoken\b/i, 'Create: put that token onto the battlefield.'],
    [/\bsacrifice\b/i, "Sacrifice: put that permanent into its owner's graveyard."],
    [/\bexile\b/i, 'Exile: remove that card from the game.'],
    [/\bequip\b/i, 'Equip: pay the equip cost to attach this Equipment to a creature you control.'],
    [/\battach\b/i, 'Attach: place the Equipment or Aura onto that creature.'],
    [/\{T\}/i, 'Tap: turn the permanent sideways; a tapped permanent cannot attack or block, unless an effect untaps it.']
  ];
  function summarizeCardText(text) {
    if (!text) return '';
    var low = String(text).toLowerCase();
    var found = [];
    KEYWORDS.forEach(function (kw) {
      var name = kw[0];
      if (new RegExp('\\b' + name.toLowerCase().replace(/[^a-z]/g, '') + '\\b', 'i').test(low.replace(/[^a-z]/g, ' '))) {
        if (found.indexOf(name) < 0) found.push(name);
      }
    });
    var extras = [];
    if (/\+1\/\+1 to (?:other|each|all|the)/i.test(text)) extras.push('gives +1/+1 to others');
    if (/draw (?:a|one|two|three|\d+) cards?/i.test(text)) extras.push('draws cards');
    if (/destroy target/i.test(text)) extras.push('destroys a target');
    if (/exile target/i.test(text)) extras.push('exiles a target');
    if (/create (?:a|an|one|two|\d+)/i.test(text) && /token/i.test(text)) extras.push('creates a token');
    if (/gains? (?:flying|trample|haste|lifelink|deathtouch)/i.test(text) && !found.length) {}
    var parts = found.concat(extras);
    // de-duplicate
    var uniq = [];
    parts.forEach(function (p) { if (uniq.indexOf(p) < 0) uniq.push(p); });
    if (uniq.length) return uniq.join(', ');
    var first = String(text).split(/[.!?]/)[0].trim();
    if (first.length > 90) first = first.slice(0, 87) + '...';
    return first;
  }

  function cardLesson(text) {
    var out = [];
    Object.keys(KEYWORD_HELP).forEach(function (k) {
      if (new RegExp('\\b' + k + '\\b', 'i').test(text)) out.push(KEYWORD_HELP[k]);
    });
    ACTION_HELP.forEach(function (a) { if (a[0].test(text)) out.push(a[1]); });
    return out;
  }

  function updateAnalysis(card, ev, line) {
    if (!card) return;
    var name = card.name;
    var info = card.type || card.cmc != null || card.text || card.pt ? card : cardInfo(name, ev);
    var who = (line && line.who) || 'Marta';
    var img = info.img || (ev && ev.img) || '';
    var type = info.type || (ev && ev.k === 'creature' ? 'Creature' : 'Spell');
    var meta = [type];
    if (info.cmc != null && info.cmc !== '') meta.push('mana value ' + info.cmc);
    if (info.pt) meta.push(info.pt);
    var text = summarizeCardText(info.text || '');
    var cardBox = $('#wwAnalysisCard');
    if (cardBox) cardBox.innerHTML = img ? '<img src="' + img + '" alt="' + name + '">' : name;
    var textBox = $('#wwAnalysisText');
    if (textBox) {
      textBox.innerHTML =
        '<h3>' + name + '</h3>' +
        '<p class="ww-zoom-meta">' + meta.join(' · ') + '</p>' +
        (text ? '<p class="ww-zoom-text">' + text + '</p>' : '') +
        (line && line.text ? '<p class="comment"><b>' + who + ':</b> “' + line.text + '”</p>' : '');
    }
  }

  function quickAnalysis(card, ev) {
    var type = (card.type || '').toLowerCase();
    var role = (card.role || '').toLowerCase();
    var roleLine = {
      threat: 'A threat that pressures the life total.',
      mana: 'Produces mana for the rest of the game.',
      draw: 'Draws cards to refill the hand.',
      removal: 'Removes a creature from the board.',
      pump: 'Boosts a creature for the fight.',
      evasion: 'Hard to block.',
      body: 'A big body for its cost.',
      utility: 'A flexible utility spell.'
    }[role] || '';
    var mana = card.cmc != null && card.cmc !== '' ? 'Mana value ' + card.cmc + '. ' : '';
    var pt = card.pt ? 'A ' + card.pt + ' creature. ' : '';
    var headline = card.pt ? pt + mana : mana + 'A ' + (card.type || 'spell') + '. ';
    return (headline + roleLine).trim();
  }

  function firstPlayZoom(card, ev, line, side) {
    var name = card && card.name;
    if (!name || state.seenCards[name]) return;
    state.seenCards[name] = true;
    updateAnalysis(card, ev, line);
    var exp = $('#wwExplain');
    if (exp) { exp.hidden = false; }
  }

  function bubble() {
    var m = state.match;
    if (!m) return;
    var wa = worldOf(m.a.world), wb = worldOf(m.b.world);
    var pick = Math.random() < 0.5 ? ['A', wa] : ['B', wb];
    var lines = (pick[1] && pick[1].banter) || [];
    if (!lines.length) return;
    var box = $('#wwBubble' + pick[0]);
    box.textContent = lines[Math.floor(Math.random() * lines.length)];
    box.classList.add('show');
    setTimeout(function () { box.classList.remove('show'); }, 4200);
  }

  function dragStart(e) {
    var card = e.target.closest('.ww-card');
    if (!card) return;
    var rect = card.getBoundingClientRect();
    card.classList.add('dragging');
    card.style.position = 'fixed';
    card.style.left = rect.left + 'px';
    card.style.top = rect.top + 'px';
    card.style.width = rect.width + 'px';
    card.style.pointerEvents = 'none';
    var dx = e.clientX - rect.left, dy = e.clientY - rect.top;

    function move(ev) {
      card.style.left = (ev.clientX - dx) + 'px';
      card.style.top = (ev.clientY - dy) + 'px';
    }

    function up(ev) {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      card.classList.remove('dragging');
      card.style.pointerEvents = '';
      var drop = document.elementFromPoint(ev.clientX, ev.clientY);
      var field = drop && drop.closest ? drop.closest('.ww-field') : null;
      if (field) {
        card.style.position = '';
        card.style.left = card.style.top = card.style.width = '';
        field.appendChild(card);
      } else {
        card.style.position = '';
        card.style.left = card.style.top = card.style.width = '';
      }
    }

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  /* --------------------------------------------------- rules check */
  function rulesPanel() {
    var box = $('#wwRules');
    if (!box.hidden) { box.hidden = true; return; }
    var m = state.match;
    if (!m || !state.audit) return;
    $('#wwRulesNote').textContent = state.audit.note;
    var body = $('#wwRulesBody');
    body.innerHTML = '';
    [['a', m.a], ['b', m.b]].forEach(function (pair) {
      var side = pair[1];
      var cards = state.audit.sets[side.world] || {};
      var names = Object.keys(cards);
      var bad = names.filter(function (n) { return cards[n].missing.length; });
      var col = el('div');
      var head = '<h4>' + side.name + ' · ' + side.world.toUpperCase() + '</h4>';
      var stats = '<p class="' + (bad.length ? 'bad' : 'ok') + '">' + names.length +
        ' cards checked · ' + (bad.length ? bad.length + ' with a rule the engine may miss' :
        'every mechanic has code in the engine') + '</p>';
      var list = bad.length
        ? '<ul>' + bad.map(function (n) {
          return '<li>' + n + ' — ' + cards[n].missing.join(', ') + '</li>';
        }).join('') + '</ul>'
        : '<ul><li class="ok">Nothing to flag.</li></ul>';
      col.innerHTML = head + stats + list;
      body.appendChild(col);
    });
    box.hidden = false;
  }


  var SPEECH_NAMES = null;
  function speechFilter() {
    if (SPEECH_NAMES) return SPEECH_NAMES;
    SPEECH_NAMES = {};
    SPEECH_NAMES['Marta'] = true;
    SPEECH_NAMES['Chad'] = true;
    SPEECH_NAMES['Sorin'] = true;
    SPEECH_NAMES['Nissa'] = true;
    if (state.cardMap) { Object.keys(state.cardMap).forEach(function (n) { SPEECH_NAMES[n.toLowerCase()] = true; }); }
    Object.keys(LANDS || {}).forEach(function (k) { SPEECH_NAMES[(LANDS[k].name || k).toLowerCase()] = true; });
    return SPEECH_NAMES;
  }
  function speechText(line) {
    if (!line || !line.text) return '';
    var names = speechFilter();
    return String(line.text).split(/\s+/).filter(function (t) { return !names[t.toLowerCase()]; }).join(' ');
  }
  function step() {
    var m = state.match;
    if (!m) return;
    if (state.index >= m.script.length) {
      var cur = state.data.matches.indexOf(state.match);
      var last = (cur + 1 >= state.data.matches.length);
      stop();
      sfx('win');
      if (!last) setTimeout(function () { nextMatch(); }, 1400);
      return;
    }
    var line = m.script[state.index];
    showLine(line);
    state.index += 1;
    var base = line.big ? BASE_MS * 1.35 : BASE_MS;
    var delay = base / state.speed;
    var speak = (line.who ? line.who + '. ' : '') + speechText(line);
    if (line.ev && line.ev.card) {
      var cinfo = cardInfo(line.ev.card, line.ev);
      var csumm = summarizeCardText((cinfo && cinfo.text) || '');
      if (csumm) speak += ' ' + csumm + '.';
    }
    if (window.speechSynthesis && speak.trim()) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
      var u = new SpeechSynthesisUtterance(speak);
      u.rate = Math.max(0.7, Math.min(2, state.speed));
      u.volume = Math.max(0.2, Math.min(1, state.volume * 4));
      u.onend = function () { if (!state.playing) return; state.timer = setTimeout(step, 320 / state.speed); };
      u.onerror = function () { if (!state.playing) return; state.timer = setTimeout(step, delay); };
      window.speechSynthesis.speak(u);
      return;
    }
    state.timer = setTimeout(step, delay);
  }

  function play() {
    if (!state.match) return;
    audioInit();
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
    if (state.index >= state.match.script.length) state.index = 0;
    state.playing = true;
    document.body.classList.add('playing');
    var btn = $('#wwPlay');
    if (btn) btn.textContent = '⏸ Pause';
    step();
  }

  function stop() {
    state.playing = false;
    clearTimeout(state.timer);
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    document.body.classList.remove('playing');
    var btn2 = $('#wwPlay');
    if (btn2) btn2.textContent = '▶ Play';
  }

  function loadMatch(i) {
    stop();
    state.seenCards = {};
    state.match = state.data.matches[i];
    var sel = $('#wwMatch');
    if (sel) sel.value = String(i);
    setStage(state.match);
    markLive();
  }

  function nextMatch() {
    var cur = state.data.matches.indexOf(state.match);
    var nxt = (cur + 1) % state.data.matches.length;
    loadMatch(nxt);
    play();
  }

  /* ------------------------------------------------------------ boot */
  function buildCardMap() {
    state.cardMap = {};
    var sets = (state.collections && state.collections.sets) || [];
    sets.forEach(function (s) {
      Object.keys(s.packs || {}).forEach(function (c) {
        var p = s.packs[c];
        (p.creatures || []).concat(p.spells || []).forEach(function (card) { state.cardMap[card.name] = card; });
      });
    });
    /* Extra card records saved in the broadcast file (cards outside collections.json). */
    var extra = state.data && state.data.card_data;
    if (extra) {
      Object.keys(extra).forEach(function (name) {
        var card = extra[name];
        if (card && typeof card === 'object') state.cardMap[name] = card;
      });
    }
  }

  function boot() {
    Promise.all([
      fetch(DATA_URL).then(function (r) { return r.json(); }),
      fetch('data/war/collections.json').then(function (r) { return r.json(); }).catch(function () { return null; })
    ]).then(function (res) {
      var d = res[0];
      state.data = d;
      state.collections = res[1];
      buildCardMap();
      buildWorlds();
      buildTable();
      buildBracket();
      buildMatches();
      loadMatch(0);
      var win = d.worlds.filter(function (w) { return w.player === d.champion; })[0];
      var chip = win && document.querySelector('.ww-world[data-code="' + win.code + '"]');
      if (chip) chip.classList.add('champ');
      setTimeout(function () { play(); }, 900);
    }).catch(function (e) {
      var qErr = $('#wwLine');
      if (qErr) qErr.textContent = 'Cannot load data/war/worlds.json: ' + e.message;
      else { console.error('Cannot load data/war/worlds.json:', e); }
    });

    var rulesBtn = $('#wwRulesBtn');
    if (rulesBtn) rulesBtn.addEventListener('click', rulesPanel);
    var rulesClose = $('#wwRulesClose');
    if (rulesClose) rulesClose.addEventListener('click', function () { $('#wwRules').hidden = true; });
    document.addEventListener('pointerdown', dragStart);

    /* Broadcast controls (the bar hides itself while the match plays). */
    var playBtn = $('#wwPlay');
    if (playBtn) playBtn.addEventListener('click', function () {
      if (state.playing) stop(); else play();
    });
    var matchSel = $('#wwMatch');
    if (matchSel) matchSel.addEventListener('change', function () {
      loadMatch(Number(matchSel.value) || 0);
      play();
    });
    var speedSel = $('#wwSpeed');
    if (speedSel) {
      speedSel.value = String(state.speed);
      speedSel.addEventListener('change', function () {
        state.speed = Number(speedSel.value) || 1.5;
      });
    }
    var volInp = $('#wwVol');
    if (volInp) {
      volInp.value = String(state.volume);
      volInp.addEventListener('input', function () {
        state.volume = Number(volInp.value);
        if (audio.master) audio.master.gain.value = state.volume;
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.code !== 'Space') return;
      var tag = (e.target && e.target.tagName) || '';
      if (/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(tag)) return;
      e.preventDefault();
      if (state.playing) stop(); else play();
    });
    var stageEl = $('.ww-stage');
    if (window.ResizeObserver && stageEl) new ResizeObserver(queueLayout).observe(stageEl);
    window.addEventListener('resize', queueLayout);

    fetch('data/war/rules_audit.json').then(function (r) { return r.json(); })
      .then(function (a) { state.audit = a; })
      .catch(function () { state.audit = null; });
  }

  /* Draw one exact script line on the board (used by the video capture). */
  function showLineAt(index) {
    var m = state.match;
    if (!m) return;
    var line = m.script[index];
    if (!line) return;
    stop();
    state.index = index;
    state.bubbleAt = 1e9;
    document.body.classList.add('playing');
    showLine(line);
    var b = document.querySelectorAll('.ww-bubble.show');
    for (var i = 0; i < b.length; i++) b[i].classList.remove('show');
  }

  window.WAR = { version: VERSION, state: state, play: play, stop: stop, load: loadMatch, show: showLineAt, layout: layoutBoard };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
