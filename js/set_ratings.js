/* ============================================================
   Heraldo · fuerza de los sets jugables

   Juega las 10 parejas de cada set contra las de los demás y guarda
   el porcentaje de victorias. La página de Sets enseña de 1 a 5
   estrellas con ese número. Sin tanda propia manda la medida de
   `data/herald_strength.js`, para que salga en cualquier navegador.

   Mazos: el criterio del propio editor (`smartSpells`): 12 cartas
   no básicas por color y 8 tierras básicas del mismo color. Heraldo:
   la mejor criatura de las 24 no básicas.

   Consola:
     await __setRatings.run(50)          // 50 partidas por pareja
     __setRatings.status()               // progreso
     __setRatings.report()               // tabla ordenada
   ============================================================ */
(function () {
  'use strict';
  if (!((window.__CAPTAIN_ONLY === true) ||
    (typeof FORMAT !== 'undefined' && String(FORMAT).toLowerCase() === 'captain'))) return;

  var KEY = 'heraldo:setratings:v1';
  var SETS = ['aer','afr','akh','bfz','blb','bro','dft','dmu','dom','dsk','dtk','ecl','eld','emn','eoe','fdn','fin','fra','frf','grn','hob','hou','iko','khm','kld','lci','m19','m20','m21','mid','mkm','mom','msh','neo','ogw','one','ori','otj','rix','rna','snc','soi','sos','spm','stx','tdm','thb','tla','tmt','trk','vow','war','woe','xln','znr'];
  var COLORS = ['W', 'U', 'B', 'R', 'G'];
  var BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  var PAIRS = [];
  for (var i = 0; i < COLORS.length; i++) {
    for (var j = i + 1; j < COLORS.length; j++) PAIRS.push([COLORS[i], COLORS[j]]);
  }
  var MUTE = ['renderBoard', 'renderPhase', 'renderCommand', 'renderLog', 'jBanner', 'toast', 'burstAt', 'jimpact', 'floatAt', 'paint'];

  var RUN = { busy: false, stop: false, set: '', pair: '', done: 0, total: 0, started: 0, discarded: 0 };
  var DECKS = null;

  /* ---------- datos guardados ---------- */

  function blank() { return { v: 1, at: 0, perPair: 0, sets: {} }; }
  function data() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (d && d.v === 1 && d.sets) return d;
    } catch (e) {}
    /* sin tanda propia: la medida guardada en `data/herald_strength.js`, para
       que las estrellas salgan también en otro navegador o en la web */
    var f = window.__HERALD_STRENGTH;
    if (f && f.v === 1 && f.sets) return JSON.parse(JSON.stringify(f));
    return blank();
  }
  function save(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
  }

  /* ---------- estrellas ---------- */

  /* Media del campo = 50 %: cada partida da una victoria y una derrota. */
  function stars(wr) {
    if (wr == null || !isFinite(wr)) return 0;
    if (wr >= 0.57) return 5;
    if (wr >= 0.53) return 4;
    if (wr >= 0.48) return 3;
    if (wr >= 0.45) return 2;
    return 1;
  }

  /* ---------- mazos ---------- */

  function scoreOf(c) {
    var t = String(c.oracle || c.en || ''), s = 0;
    if (c.creature) {
      s = 3 + (c.pow || 0) + (c.tou || 0) * 1.15 - Math.max(0, (c.cmc || 0) - 4) * 0.6;
      (c.kw || []).forEach(function (k) {
        s += ({ flying: 1.2, 'first strike': 0.6, 'double strike': 1.4, deathtouch: 1.1, lifelink: 0.9,
          vigilance: 0.5, trample: 0.7, haste: 0.5, menace: 0.5, ward: 0.7 })[k] || 0.2;
      });
    } else {
      s = 1.5 - Math.max(0, (c.cmc || 0) - 4) * 0.8;
      if (/destroy target|deals? \d+ damage to (?:any|target)|exile target/i.test(t)) s += 2.2;
      if (/draw (?:a|one|two|three|\d+) cards?/i.test(t)) s += 1.4;
      if (/counter target spell/i.test(t)) s += 1.2;
      if (/create .* token/i.test(t)) s += 0.7;
    }
    if (c.rarity === 'mythic') s += 0.5; else if (c.rarity === 'rare') s += 0.35; else if (c.rarity === 'uncommon') s += 0.15;
    return s;
  }

  function packFor(pool, color) {
    var legal = pool.filter(function (c) {
      return c && !c.land && !/\bland\b/i.test(String(c.type || '')) &&
        Array.isArray(c.ci) && c.ci.length === 1 && c.ci[0] === color;
    });
    var names = [], used = {};
    var smart = window.__heraldCriteria && window.__heraldCriteria.smartSpells;
    var pick = null;
    if (typeof smart === 'function') { try { pick = smart(legal, []); } catch (e) { pick = null; } }
    if (pick && pick.length) {
      pick.forEach(function (c) { if (names.length < 12 && !used[c.name]) { used[c.name] = 1; names.push(c.name); } });
    }
    /* si el criterio del editor no da 12, se completa por puntuación propia */
    if (names.length < 12) {
      legal.slice().sort(function (a, b) { return scoreOf(b) - scoreOf(a); }).forEach(function (c) {
        if (names.length < 12 && !used[c.name]) { used[c.name] = 1; names.push(c.name); }
      });
    }
    for (var k = 0; k < 8; k++) names.push(BASIC[color]);
    return names;
  }

  function heraldOf(cards, pool) {
    var byName = {};
    (pool || []).forEach(function (c) { byName[c.name] = c; });
    var best = null, bestScore = -1;
    cards.forEach(function (n) {
      var c = byName[n];
      if (!c || !c.creature || /\bland\b/i.test(String(c.type || ''))) return;
      var s = (c.cmc || 0) * 2 + (c.pow || 0) + (c.tou || 0) + (String(c.oracle || '').length > 40 ? 3 : 0);
      if (s > bestScore) { bestScore = s; best = n; }
    });
    return best;
  }

  /* El criterio del editor (`smartSpells`) elige con azar: cinco llamadas con
     las mismas cartas dan cinco mazos distintos. Con un solo mazo por pareja,
     cada tanda medía la suerte de ese sorteo (NEO dio 43,8 %, 62,8 % y 36,8 %
     con el mismo motor). Aquí se montan tres mazos por pareja con semilla fija
     y cada partida usa uno: la medida deja de depender de una tirada. */
  var VARIANTS = 3;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function withSeed(seed, fn) {
    var real = Math.random;
    Math.random = mulberry32(seed);
    try { return fn(); } finally { Math.random = real; }
  }

  function decksFor(code, pool) {
    var out = {};
    PAIRS.forEach(function (p, pi) {
      var list = [];
      for (var v = 0; v < VARIANTS; v++) {
        var seed = (pi + 1) * 7919 + (v + 1) * 104729;
        var packs = {};
        COLORS.forEach(function (c) {
          packs[c] = withSeed(seed + c.charCodeAt(0) * 31, function () { return packFor(pool, c); });
        });
        var cards = packs[p[0]].concat(packs[p[1]]);
        var h = heraldOf(cards, pool);
        list.push({
          name: code.toUpperCase() + ' ' + p.join(''), cards: cards,
          captain: h, commander: h, identity: p.slice(), sets: code.toUpperCase(),
          source: code, basicArt: {}, basicArtLang: '',
        });
      }
      out[p.join('')] = list;
    });
    return out;
  }

  async function buildAll() {
    if (DECKS) return DECKS;
    var all = {};
    for (var i = 0; i < SETS.length; i++) {
      var code = SETS[i];
      var pool = await window.HeraldCache.cachedPool(code);
      if (!pool) pool = await window.HeraldCache.loadSetCards(code, {});
      all[code] = decksFor(code, pool);
    }
    DECKS = all;
    return all;
  }

  /* ---------- la tanda ---------- */

  function mute() {
    var saved = {};
    MUTE.forEach(function (f) {
      try { if (typeof window[f] === 'function') { saved[f] = window[f]; window[f] = function () {}; } } catch (e) {}
    });
    return saved;
  }
  function unmute(saved) {
    Object.keys(saved).forEach(function (f) { try { window[f] = saved[f]; } catch (e) {} });
  }

  /* Cede el hilo con un macrotarea: sin esto la tanda de 8.000 partidas deja
     la pestaña sin responder (las promesas del motor se resuelven al momento). */
  var chan = (typeof MessageChannel === 'function') ? new MessageChannel() : null;
  var waiters = [];
  if (chan) chan.port1.onmessage = function () { var r = waiters.shift(); if (r) r(); };
  var lastYield = 0;
  function breathe() {
    if (Date.now() - lastYield < 15) return;
    lastYield = Date.now();
    return chan ? new Promise(function (r) { waiters.push(r); chan.port2.postMessage(0); })
      : new Promise(function (r) { setTimeout(r, 0); });
  }

  async function run(perPair, opts) {
    opts = opts || {};
    perPair = Math.max(5, Math.min(200, perPair || 50));
    if (RUN.busy) return { error: 'ya en marcha' };
    var D = await buildAll();
    var d = data();
    /* `opts.only: ['grn']` mide un solo set (para estudiar un caso concreto). */
    var only = Array.isArray(opts.only) && opts.only.length ? opts.only.map(function (c) { return String(c).toLowerCase(); }) : null;
    var todo = SETS.filter(function (c) {
      if (only) return only.indexOf(c) >= 0;
      return opts.force || (d.sets[c] && d.sets[c].games || 0) < perPair * PAIRS.length;
    });
    RUN.busy = true; RUN.stop = false; RUN.discarded = 0;
    RUN.started = Date.now();
    RUN.total = todo.length * PAIRS.length * perPair;
    RUN.done = 0;
    var saved = mute();
    var realEnd = typeof endGame === 'function' ? endGame : null;
    try { endGame = function () { var s = (typeof G !== 'undefined' ? G : null); if (s && !s.over) s.over = true; }; } catch (e) {}
    window.__simFast = true;
    d.perPair = perPair; d.at = Date.now();
    try {
      for (var si = 0; si < todo.length; si++) {
        var code = todo[si];
        RUN.set = code;
        d.sets[code] = { w: 0, l: 0, d: 0, games: 0, pairs: {} };
        var others = SETS.filter(function (c) { return c !== code; });
        for (var pi = 0; pi < PAIRS.length; pi++) {
          var pair = PAIRS[pi], key = pair.join('');
          RUN.pair = key;
          var mineList = D[code][key] || [];
          var rowP = d.sets[code].pairs[key] = { w: 0, l: 0, d: 0 };
          for (var g = 0; g < perPair; g++) {
            if (RUN.stop) throw new Error('cancelado');
            var oc = others[(pi + g) % others.length];
            var op = PAIRS[(pi * 3 + g) % PAIRS.length].join('');
            var theirList = D[oc][op] || [];
            if (!mineList.length || !theirList.length) { continue; }
            var mine = mineList[g % mineList.length];
            var theirs = theirList[(g + pi) % theirList.length];
            var r = null;
            try {
              /* la mitad de las veces el mazo propio juega de asiento B */
              if (g % 2 === 0) r = await window.__battleTest.game(mine, theirs, true);
              else r = await window.__battleTest.game(theirs, mine, false);
            } catch (e) { r = null; }
            RUN.done++;
            await breathe();
            if (!r) { RUN.discarded++; continue; }
            d.sets[code].games++;
            if (r.win > 0) { d.sets[code].w++; rowP.w++; }
            else if (r.win < 0) { d.sets[code].l++; rowP.l++; }
            else { d.sets[code].d++; rowP.d++; }
          }
        }
        save(d);
      }
      d.at = Date.now();
      save(d);
    } finally {
      window.__simFast = false;
      if (realEnd) { try { endGame = realEnd; } catch (e) {} }
      unmute(saved);
      RUN.busy = false;
      RUN.set = '';
    }
    return report();
  }

  function report() {
    var d = data();
    var out = SETS.map(function (code) {
      var s = d.sets[code] || { w: 0, l: 0, d: 0, games: 0 };
      var g = s.w + s.l + s.d;
      var wr = g ? (s.w + s.d * 0.5) / g : null;
      return { set: code, games: g, wins: s.w, losses: s.l, draws: s.d, wr: wr, stars: stars(wr) };
    }).filter(function (x) { return x.games > 0; });
    out.sort(function (a, b) { return b.wr - a.wr; });
    return { at: d.at, perPair: d.perPair, rows: out };
  }

  function status() {
    return {
      busy: RUN.busy, set: RUN.set, pair: RUN.pair, done: RUN.done, total: RUN.total,
      ms: RUN.busy ? Date.now() - RUN.started : 0, discarded: RUN.discarded,
    };
  }

  /* lo que usa la página y la consola: nada más */
  window.__setRatings = {
    run: run,
    stop: function () { RUN.stop = true; },
    status: status,
    report: report,
  };
})();
