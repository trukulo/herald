/* War of the Worlds: bulk simulator on the real web engine.
   Runs inside the page (index.html + js/*.js) and calls window.__battleTest.game
   for every game. Keeps the tournament format of tools/war/legal_engine.py:
   two groups of six, round robin, top four of each group, quarter-finals,
   semi-finals and final; Bo3 with one veto per colour and no repeated pair.
   Every game gets its own seeded Math.random so a tournament is reproducible. */
(function () {
  'use strict';
  var COLORS = ['W', 'U', 'B', 'R', 'G'];
  var D = null;
  /* aprendizaje intra-torneo (no permanente): se reinicia en cada torneo */
  var PAIR_STATS = {}, PAIR_VS = {}, VETO_STATS = {};
  var K_LEARN = 10, K_VETO = 12, PRIOR_N = 8;

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* balanced: elige la pareja que mantiene el uso de colores lo mas equilibrado
     posible (en vez de barajar al azar el orden). */
  function colorCounts(set) {
    if (!D.colorUse) D.colorUse = {};
    if (!D.colorUse[set.code]) D.colorUse[set.code] = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    return D.colorUse[set.code];
  }
  function pairImbalance(set, key, counts) {
    var c = counts;
    var next = {};
    for (var cc in c) next[cc] = c[cc];
    next[key[0]]++; next[key[1]]++;
    var mx = 0, mn = 1e9, sum = 0, sq = 0;
    for (var cc2 in next) { mx = Math.max(mx, next[cc2]); mn = Math.min(mn, next[cc2]); sum += next[cc2]; sq += next[cc2] * next[cc2]; }
    return (mx - mn) * 10 + (sq - sum * sum / 5);
  }
  function bestPair(set, banned, used) {
    var cands = [];
    for (var i = 0; i < set.pairs.length; i++) {
      var k = set.pairs[i][0];
      if (banned && k.indexOf(banned) >= 0) continue;
      if (used.indexOf(k) >= 0) continue;
      cands.push(k);
    }
    if (!cands.length) return null;
    if (D.balanced) {
      var counts = colorCounts(set);
      var best = null, bs = 1e18;
      for (var j = 0; j < cands.length; j++) {
        var sc = pairImbalance(set, cands[j], counts);
        if (sc < bs || (sc === bs && strengthOf(set, cands[j]) > strengthOf(set, best))) { bs = sc; best = cands[j]; }
      }
      if (best) { counts[best[0]]++; counts[best[1]]++; }
      return best;
    }
    return cands[0];
  }

  function strengthOf(set, key) {
    for (var i = 0; i < set.pairs.length; i++) if (set.pairs[i][0] === key) return set.pairs[i][1];
    return -1;
  }

  function addStat(obj, key, won) {
    if (!obj[key]) obj[key] = { w: 0, l: 0 };
    if (won) obj[key].w++; else obj[key].l++;
  }
  function pairStats(k) { return (k && PAIR_STATS[k]) ? PAIR_STATS[k] : { w: 0, l: 0 }; }
  function pairVsStats(a, b) { var key = a + '|' + b; return PAIR_VS[key] ? PAIR_VS[key] : { w: 0, l: 0 }; }
  function vetoStats(player, rival, color) { var key = player + '|' + rival + '|' + color; return VETO_STATS[key] ? VETO_STATS[key] : { w: 0, l: 0 }; }
  function learnedPairAdj(k) {
    var r = pairStats(k); var n = r.w + r.l;
    if (n < 3) return 0;
    return (r.w / n - 0.5) * K_LEARN;
  }
  function chooseVeto(set, used, playerCode, rivalCode) {
    var best = null, bs = null;
    for (var i = 0; i < COLORS.length; i++) {
      var col = COLORS[i];
      var k = bestPair(set, col, used);
      var sc = k ? (strengthOf(set, k) + learnedPairAdj(k)) : -1;
      if (playerCode && rivalCode) {
        var vr = vetoStats(playerCode, rivalCode, col); var vn = vr.w + vr.l;
        if (vn >= 2) {
          var bonus = K_VETO * (vr.w / vn - 0.5) * vn / (vn + 4);
          sc -= bonus;
        }
      }
      if (best === null || sc < bs) { best = col; bs = sc; }
    }
    return best;
  }

  /* ---------- decisiones inteligentes (opt-in: payload.smart) ----------
     El algoritmo base usa solo la fuerza del propio mazo: el veto quita al rival
     el color que le deja la mejor pareja mas debil.  El modo smart mira tambien
     el enfrentamiento entre parejas (D.matchup y D.colorRate, sacados de
     lote200b) para elegir el color a vetar y la pareja con la que responder. */
  var K_MATCH = 30;
  function colourRate(k) {
    if (!D.colorRate) return 0.5;
    var s = 0, n = 0;
    for (var i = 0; i < k.length; i++) { if (D.colorRate[k[i]] != null) { s += D.colorRate[k[i]]; n++; } }
    return n ? s / n : 0.5;
  }
  function staticWinProb(a, b) {
    if (!a || !b || a === b) return 0.5;
    if (D.matchup) {
      var v = D.matchup[a + '|' + b];
      if (typeof v === 'number') return v;
      var r = D.matchup[b + '|' + a];
      if (typeof r === 'number') return 1 - r;
    }
    return 0.5 + (colourRate(a) - colourRate(b)) / 200;
  }
  function winProb(a, b) {
    if (!a || !b || a === b) return 0.5;
    var sp = staticWinProb(a, b);
    var r = pairVsStats(a, b); var n = r.w + r.l;
    if (n === 0) return sp;
    return (r.w + PRIOR_N * sp) / (n + PRIOR_N);
  }
  function pairScore(set, key, oppKey) {
    return strengthOf(set, key) + learnedPairAdj(key) + kMatch(set) * (winProb(key, oppKey) - 0.5);
  }
  function bestResponse(set, banned, used, oppKey) {
    var best = null, bs = -1e9;
    for (var i = 0; i < set.pairs.length; i++) {
      var k = set.pairs[i][0];
      if (banned && k.indexOf(banned) >= 0) continue;
      if (used.indexOf(k) >= 0) continue;
      var sc = pairScore(set, k, oppKey);
      if (best === null || sc > bs) { best = k; bs = sc; }
    }
    return best;
  }
  /* K_MATCH puede variar por mundo (ver K_MATCH_OVERRIDE). */
  var K_MATCH_DEFAULT = 30;
  var K_MATCH_OVERRIDE = {};
  function kMatch(set) {
    if (set && set.code && Object.prototype.hasOwnProperty.call(K_MATCH_OVERRIDE, set.code)) return K_MATCH_OVERRIDE[set.code];
    return K_MATCH_DEFAULT;
  }
  function chooseVetoVs(oppSet, oppUsed, myKey, playerCode, rivalCode, auditLog) {
    var best = null, bs = null;
    var candidates = [];
    for (var i = 0; i < COLORS.length; i++) {
      var col = COLORS[i];
      var k = bestResponse(oppSet, col, oppUsed, myKey);
      var sc = k ? pairScore(oppSet, k, myKey) : -1e9;
      var bonus = 0, vn = 0;
      if (playerCode && rivalCode) {
        var vr = vetoStats(playerCode, rivalCode, col); vn = vr.w + vr.l;
        if (vn >= 2) {
          bonus = K_VETO * (vr.w / vn - 0.5) * vn / (vn + 4);
          sc -= bonus;
        }
      }
      candidates.push({ color: col, rivalPair: k, score: sc, bonus: bonus, n: vn });
      if (best === null || sc < bs) { best = col; bs = sc; }
    }
    if (auditLog) auditLog.push({ type: 'veto', player: playerCode, rival: rivalCode, oppSet: oppSet ? oppSet.code : null, myKey: myKey, candidates: candidates, chosen: best });
    return best;
  }

  function roundRobin(codes) {
    var arr = codes.slice(), n = arr.length, out = [];
    for (var r = 0; r < n - 1; r++) {
      var pairs = [];
      for (var i = 0; i < n / 2; i++) pairs.push([arr[i], arr[n - 1 - i]]);
      out.push(pairs);
      arr = [arr[0], arr[n - 1]].concat(arr.slice(1, n - 1));
    }
    return out;
  }

  async function playSeries(x, y, mid, rnd, group, seed, stats) {
    var A = D.sets[x], B = D.sets[y];
    var usedA = [], usedB = [], score = [0, 0], games = [];
    var audit = [];
    /* Roll two d20 before game 1: the highest roll starts. Games 2 and 3 alternate. */
    var drng = rng((Math.imul(seed, 0x9E3779B1) ^ Math.imul(mid, 0x85EBCA6B)) >>> 0);
    var rollA = 1 + Math.floor(drng() * 20), rollB = 1 + Math.floor(drng() * 20);
    while (rollA === rollB) {
      rollA = 1 + Math.floor(drng() * 20); rollB = 1 + Math.floor(drng() * 20);
    }
    var starterA = rollA > rollB;
    for (var gi = 0; gi < 3; gi++) {
      var pa, pb, veto = null;
      if (!D.smart) {
        if (D.noVeto || gi === 0) {
          pa = bestPair(A, null, usedA);
          pb = bestPair(B, null, usedB);
        } else {
          veto = { a: chooseVeto(B, usedB, x, y), b: chooseVeto(A, usedA, y, x) };
          pb = bestPair(B, veto.a, usedB);
          pa = bestPair(A, veto.b, usedA);
        }
      } else if (D.noVeto || gi === 0) {
        /* cada uno elige la pareja que mejor responde a la mejor pareja del otro */
        var bEst = bestPair(B, null, usedB);
        pa = bestResponse(A, null, usedA, bEst);
        pb = bestResponse(B, null, usedB, pa);
        audit.push({ game: gi + 1, aRef: null, bRef: null, banA: null, banB: null, pairs: { a: pa, b: pb }, bEst: bEst, paScore: pairScore(A, pa, pb), pbScore: pairScore(B, pb, pa) });
      } else {
        /* veto: cada uno quita al rival el color que deja su mejor pareja mas floja
           contra la pareja con la que espera responder */
        var aRef = bestResponse(A, null, usedA, bestPair(B, null, usedB)) || bestPair(A, null, usedA);
        var bRef = bestResponse(B, null, usedB, bestPair(A, null, usedA)) || bestPair(B, null, usedB);
        var banB = chooseVetoVs(B, usedB, aRef, x, y, audit);
        var banA = chooseVetoVs(A, usedA, bRef, y, x, audit);
        veto = { a: banB, b: banA };
        pb = bestResponse(B, banB, usedB, aRef);
        pa = bestResponse(A, banA, usedA, pb);
        audit.push({ game: gi + 1, aRef: aRef, bRef: bRef, banA: banA, banB: banB, pairs: { a: pa, b: pb }, paScore: pairScore(A, pa, pb), pbScore: pairScore(B, pb, pa) });
      }
      usedA.push(pa); usedB.push(pb);
      var firstA = (gi % 2 === 0) ? starterA : !starterA;
      var deckFirst = firstA ? A.decks[pa] : B.decks[pb];
      var deckSecond = firstA ? B.decks[pb] : A.decks[pa];
      var g = { n: gi + 1, pa: pa, pb: pb, veto: veto, winner: null, first: firstA ? 'a' : 'b' };
      var tries = 0;
      var _tg = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
      /* audit: window.__simCapture = ['mid:gi', ...] stores the game log and step trace */
      var cap = !!(window.__simCapture && window.__simCapture.indexOf(mid + ':' + gi) >= 0);
      while (!g.winner && tries < 4) {
        tries++;
        var gseed = (seed * 100003 + mid * 1009 + gi * 37 + tries * 7919) >>> 0;
        Math.random = rng(gseed);
        var r = null;
        if (cap) { try { window.__simTrace = []; } catch (e) {} }
        try { r = await window.__battleTest.game(deckFirst, deckSecond, true); }
        catch (e) { r = null; stats.errors++; }
        if (cap) {
          try {
            g.log = (G.log || []).map(function (x) { return (x && typeof x === 'object') ? (x.text || x.msg || JSON.stringify(x)) : String(x); });
            g.trace = window.__simTrace || [];
            window.__simTrace = null;
          } catch (e) {}
        }
        if (!r) { stats.timeouts++; continue; }
        stats.errs += r.errors || 0;
        if (r.win === 0) { stats.draws++; continue; }
        var firstWon = r.win > 0;
        var winner = firstWon ? (firstA ? 'a' : 'b') : (firstA ? 'b' : 'a');
        var lf = G.you.life, ls = G.ai.life;
        g.winner = winner;
        g.firstWon = firstWon;
        g.turns = r.turns;
        g.aLife = firstA ? lf : ls;
        g.bLife = firstA ? ls : lf;
      }
      g.ms = Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : 0) - _tg);
      if (!g.winner) { g.winner = 'a'; g.failed = true; stats.failed++; }
      /* aprendizaje intra-torneo: registrar resultado de este juego */
      addStat(PAIR_STATS, pa, g.winner === 'a');
      addStat(PAIR_STATS, pb, g.winner === 'b');
      addStat(PAIR_VS, pa + '|' + pb, g.winner === 'a');
      if (veto) {
        addStat(VETO_STATS, x + '|' + y + '|' + veto.a, g.winner === 'a');
        addStat(VETO_STATS, y + '|' + x + '|' + veto.b, g.winner === 'b');
      }
      score[g.winner === 'a' ? 0 : 1]++;
      games.push(g);
      if (Math.max(score[0], score[1]) === 2) break;
    }
    var winnerCode = score[0] > score[1] ? x : y;
    return {
      id: mid, round: rnd, group: group || null, x: x, y: y,
      a: D.names[x], b: D.names[y], winnerCode: winnerCode, winner: D.names[winnerCode],
      score: score, games: games, d20: [rollA, rollB], starter: starterA ? 'a' : 'b', audit: audit,
    };
  }

  async function runTournament(payload, seed) {
    D = payload;
    PAIR_STATS = {}; PAIR_VS = {}; VETO_STATS = {};
    Math.random = rng(seed >>> 0);
    var stats = { errors: 0, errs: 0, timeouts: 0, draws: 0, failed: 0 };
    var matches = [], mid = 1;
    var wins = {}, losses = {}, gl = {};
    Object.keys(D.sets).forEach(function (c) { wins[c] = 0; losses[c] = 0; gl[c] = 0; });
    /* optional: draw the two groups of six at random from the 12 worlds, seeded by seed */
    /* D.groups is a list of {group, codes, points}; support 4 groups */
    var groupList = D.groups;
    if (D.shuffleGroups) {
      var all = Object.keys(D.sets).slice();
      var srng = rng((Math.imul(seed, 0x27D4EB2F) ^ 0x9E3779B9) >>> 0);
      for (var i = all.length - 1; i > 0; i--) {
        var j = Math.floor(srng() * (i + 1));
        var tmp = all[i]; all[i] = all[j]; all[j] = tmp;
      }
      var ngroups = 4, gsize = Math.ceil(all.length / ngroups);
      var rebuilt = [];
      for (var gi = 0; gi < ngroups; gi++) {
        rebuilt.push({ group: gi + 1, codes: all.slice(gi * gsize, (gi + 1) * gsize) });
      }
      groupList = rebuilt;
    }
    /* balanced */
    if (D.balanced) {
      D.colorUse = {};
      Object.keys(D.sets).forEach(function (code) { D.colorUse[code] = { W: 0, U: 0, B: 0, R: 0, G: 0 }; });
    }
    /* group stage: round robin within each group */
    var groupCodes = groupList.map(function (g) { return g.codes.slice(); });
    for (var gi = 0; gi < groupCodes.length; gi++) {
      var grp = groupCodes[gi];
      for (var a = 0; a < grp.length; a++) {
        for (var b = a + 1; b < grp.length; b++) {
          var x = grp[a], y = grp[b];
          var m = await playSeries(x, y, mid, 'G' + (gi + 1), gi + 1, seed, stats);
          matches.push(m);
          if (m.winnerCode === x) { wins[x]++; losses[y]++; } else { wins[y]++; losses[x]++; }
          m.games.forEach(function (g) { if (g.winner === 'a') gl[y]++; else gl[x]++; });
          mid++;
        }
      }
    }
    function table(codes) {
      return codes.slice().sort(function (a, b) {
        if (wins[b] !== wins[a]) return wins[b] - wins[a];
        if (gl[a] !== gl[b]) return gl[a] - gl[b];
        if (D.power[b] !== D.power[a]) return D.power[b] - D.power[a];
        return a < b ? -1 : (a > b ? 1 : 0);
      });
    }
    var qualified = [];
    for (var gi = 0; gi < groupCodes.length; gi++) {
      var t = table(groupCodes[gi]);
      for (var k = 0; k < Math.min(4, t.length); k++) qualified.push(t[k]);
    }
    /* R16 */
    var r16Pairs = [];
    var nq = qualified.length;
    for (var i = 0; i < Math.floor(nq / 2); i++) r16Pairs.push([qualified[i], qualified[nq - 1 - i]]);
    var r16W = [];
    for (var qi = 0; qi < r16Pairs.length; qi++) {
      var q = await playSeries(r16Pairs[qi][0], r16Pairs[qi][1], mid, 'R16', null, seed, stats);
      matches.push(q); r16W.push(q.winnerCode); mid++;
    }
    /* QF */
    var qfPairs = [];
    for (var i = 0; i < r16W.length; i += 2) qfPairs.push([r16W[i], r16W[i + 1]]);
    var qfW = [];
    for (var qi = 0; qi < qfPairs.length; qi++) {
      var q = await playSeries(qfPairs[qi][0], qfPairs[qi][1], mid, 'QF', null, seed, stats);
      matches.push(q); qfW.push(q.winnerCode); mid++;
    }
    /* SF */
    var sfPairs = [];
    for (var i = 0; i < qfW.length; i += 2) sfPairs.push([qfW[i], qfW[i + 1]]);
    var sfW = [];
    for (var si = 0; si < sfPairs.length; si++) {
      var s = await playSeries(sfPairs[si][0], sfPairs[si][1], mid, 'SF', null, seed, stats);
      matches.push(s); sfW.push(s.winnerCode); mid++;
    }
    /* F */
    var f = await playSeries(sfW[0], sfW[1], mid, 'F', null, seed, stats);
    matches.push(f);
    var records = {};
    Object.keys(D.sets).forEach(function (c) { records[c] = { w: wins[c], l: losses[c], gl: gl[c], power: D.power[c], name: D.names[c] }; });
    return {
      seed: seed, champion: f.winner, championCode: f.winnerCode, matches: matches,
      groups: groupCodes, tables: {}, records: records, stats: stats,
    };
  }

  /* UI timers of the page (watchdogs, polls, delayed handlers) must not run in the middle
     of a tournament: a callback that fires at a different moment under load (two workers)
     can consume Math.random or touch state and change the result. The harness and the
     engine do not need them when __simFast is on. */
  window.__wowTournament = async function (payload, seed) {
    var st = window.setTimeout, si = window.setInterval;
    var raf = window.requestAnimationFrame, ric = window.requestIdleCallback;
    window.setTimeout = function () { return 0; };
    window.setInterval = function () { return 0; };
    window.requestAnimationFrame = function () { return 0; };
    window.requestIdleCallback = function () { return 0; };
    try { return await runTournament(payload, seed); }
    finally {
      window.setTimeout = st; window.setInterval = si;
      window.requestAnimationFrame = raf; window.requestIdleCallback = ric;
    }
  };
})();
