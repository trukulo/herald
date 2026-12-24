/* rules-enter: regla general «Whenever another creature you control enters, …» */
(function () {
  if (typeof applyTrigger !== 'function') return;
  var OK = new Set(["Aunt May", "Bristlebane Battler", "Celebrity Fencer", "Daxos, Blessed by the Sun", "Dazzling Angel", "EPF Point Squad", "East Wind Avatar", "Elas il-Kor, Sadistic Pilgrim", "Frantic Scapegoat", "Gala Greeters", "Greenhouse Propagator", "Hinterland Sanctifier", "Impassioned Orator", "Lifecreed Duo", "Mutant Town Musicians", "Pelt Collector", "Prosperous Innkeeper", "Raphael, Tough Turtle", "Reluctant Dounguard", "Rumor Gatherer", "Samwise Gamgee", "Slash, Reptile Rampager", "Social Climber", "Virulent Emissary", "Witty Roastmaster"]);   /* estas ya las resuelven otras capas: no se duplican */
  var RX = /whenever (?:another|one or more other) (nontoken )?creatures? you control enters?,\s*([^\n]+)/i;
  var KW = /flying|trample|haste|deathtouch|lifelink|menace|vigilance|first strike/g;
  var temp = [], depth = 0;
  var side = function (P) { return P === G.you ? 'you' : 'ai'; };
  var crea = function (x) { return !!(x && x.card && (x.card.creature || /creature/i.test(x.card.type || ''))); };
  var best = function (l) { return l.slice().sort(function (a, b) { return pwOf(b) - pwOf(a); })[0]; };

  function expire() {
    var now = G.turnNo + ':' + G.turn;
    temp = temp.filter(function (t) {
      if (t.now === now) return true;
      t.x.a -= t.a; t.x.b -= t.b;
      if (t.kw.length) t.x.card = Object.assign({}, t.x.card, { kw: (t.x.card.kw || []).filter(function (k) { return t.kw.indexOf(k) < 0; }) });
      return false;
    });
  }
  function until(x, a, b, kw) {
    if (!x) return;
    var add = (kw || []).filter(function (k) { return (x.card.kw || []).indexOf(k) < 0; });
    x.a += a; x.b += b;
    if (add.length) x.card = Object.assign({}, x.card, { kw: (x.card.kw || []).concat(add) });
    if (kw && kw.indexOf('haste') >= 0) x.summoning = false;
    temp.push({ x: x, a: a, b: b, kw: add, now: G.turnNo + ':' + G.turn });
  }

  function resolve(P, src, ent, eff) {
    var foe = P === G.you ? G.ai : G.you, e = eff.toLowerCase().replace(/\([^)]*\)/g, ''), m;
    var short = String(src.card.name || '').split(',')[0].toLowerCase();
    var mine = P.bf.filter(crea), theirs = foe.bf.filter(crea);
    /* «puedes pagar / descartar»: la persona decide; la IA acepta */
    var ask = function (label, go) {
      if (P === G.you && !G.auto && window.RULES && window.RULES.picker) window.RULES.picker(src.card.name, eff, [{ label: label }], function () { go(); renderBoard(); });
      else go();
      return true;
    };
    var say = function () { logLine(src.card.name + ': ' + eff, side(P)); };
    if (/^you may discard a card/.test(e)) {
      if (!P.hand.length) return true;
      return ask('Descartar la última carta de la mano', function () {
        P.gy.push(P.hand.pop()); addCtr(ent, 1); until(ent, 0, 0, ['haste']);
        ent.card = Object.assign({}, ent.card, { type: ent.card.type + ' Vampire' }); say();
      });
    }
    if ((m = e.match(/^you may pay life equal to its power/))) {
      var cost = pwOf(ent);
      if (P.life <= cost || (P !== G.you && P.life <= cost + 8)) return true;
      return ask('Pagar ' + cost + ' vidas', function () { P.life -= cost; addCtr(ent, cost); say(); });
    }
    if (/^you may pay \{2\}.*proliferate/.test(e)) {
      var c = costOf({ mana: '{2}' });
      if (!canPay(P, c, 0)) return true;
      return ask('Pagar {2} y proliferar', function () {
        if (!payMana(P, c, 0)) return;
        P.bf.forEach(function (x) { if ((x.ctr || 0) > 0) addCtr(x, 1); });
        if (foe.poison > 0) foe.poison++;
        say();
      });
    }
    if (/^it endures x/.test(e)) { addCtr(ent, src.ctr || 0); say(); return true; }
    if (/^choose one that hasn't been chosen/.test(e) || (short === 'lita' && /^choose one/.test(e))) {
      var turn = G.turnNo + ':' + G.turn;
      if (src._litaTurn !== turn) { src._litaTurn = turn; src._litaN = 0; }
      if (src._litaN === 0) addCtr(src, 1);
      else if (src._litaN === 1) spawnToken(P, { name: 'Food', creature: false, kw: [], cols: [] });
      else if (src._litaN === 2) P.life += 3;
      src._litaN++; say(); return true;
    }
    if (/target creature an opponent controls can't block/.test(e)) {
      var b = best(theirs); if (b) { until(b, 0, 0, ["can't block"]); say(); } return true;
    }
    if (/create [^.]* token/.test(e)) return false;
    var self = function (s) { return s === 'this creature' || s === short || s === 'the ' + short; };
    var who = function (s) {
      if (s === 'it' || s === 'that creature') return ent;
      if (self(s)) return src;
      if (/opponent controls/.test(s)) return best(theirs);
      return best(mine.filter(function (x) { return !/other than/.test(s) || x !== src; }));
    };
    if (/^if it has greater power or toughness|^if that creature has greater power or toughness/.test(e) && !(pwOf(ent) > pwOf(src) || thOf(ent) > thOf(src))) return true;
    if ((m = e.match(/put (a|one|two|x) \+1\/\+1 counters? on ([a-z' ]+?)(?:[.,]|$)/))) {
      addCtr(who(m[2].trim()), m[1] === 'x' ? pwOf(ent) : m[1] === 'two' ? 2 : 1);
    } else if (/oil counter/.test(e)) { src.oil = (src.oil || 0) + 1; addCtr(src, 1);
    } else if ((m = e.match(/bolster (\d+)/))) {
      addCtr(mine.slice().sort(function (a, b) { return thOf(a) - thOf(b); })[0], +m[1]);
    } else if ((m = e.match(/double (?:this creature|[a-z ]+)'s power/))) { until(src, pwOf(src), 0);
    } else if ((m = e.match(/^(.+?) gets? ([+-])(\d+|x)\/([+-])(\d+)/))) {
      var t = who(m[1].trim()), a = m[3] === 'x' ? pwOf(ent) : +m[3];
      until(t, m[2] === '-' ? -a : a, m[4] === '-' ? -m[5] : +m[5], (e.split('until')[0].split(/and (?:gains|has)/)[1] || '').match(KW) || []);
    } else if ((m = e.match(/^(.+?) gains (?:your choice of )?([a-z ,]+?) until/))) {
      var k = m[2].match(KW) || [];
      until(who(m[1].trim()), 0, 0, /choice/.test(e) ? k.slice(0, 1) : k);
    } else if ((m = e.match(/each opponent loses (\d+) life/)) || (m = e.match(/deals (\d+) damage to (?:target|each) opponent/))) { foe.life -= +m[1];
    } else if (/deals damage equal to that creature's power/.test(e)) {
      var n = pwOf(ent), v = best(theirs.filter(function (x) { return thOf(x) - x.dmg <= n; }));
      if (v) v.dmg += n; else foe.life -= n;
    } else if ((m = e.match(/deals (\d+) damage to it/))) { ent.dmg += +m[1];
      if (/dinosaur/i.test(ent.card.type || '')) until(src, 2, 0);
    } else if (/^untap/.test(e)) { src.tapped = false;
    } else if (typeof applySpell === 'function' && !/target creature/.test(e)) {
      applySpell(P, Object.assign({}, src.card, { oracle: eff, en: eff }), src.card.name, true, src); return true;
    } else return false;
    logLine(src.card.name + ': ' + eff, side(P));
    return true;
  }

  function entered(P, ent) {
    if (!P || !ent || ent._enterSeen || !crea(ent) || depth > 3) return;
    ent._enterSeen = true; depth++;
    try {
      P.bf.slice().forEach(function (src) {
        if (src === ent || !src.card || OK.has(src.card.name)) return;
        var m = String(src.card.oracle || '').match(RX);
        if (m && !(m[1] && ent.token)) resolve(P, src, ent, m[2].trim());
      });
      if (typeof checkDeaths === 'function') checkDeaths();
    } catch (e) { console.warn('rules-enter', e); }
    depth--;
  }

  /* ── «Whenever another creature (you control) dies» ── */
  var DIE_OK = new Set(["Agent Venom", "Elas il-Kor, Sadistic Pilgrim", "Erebos, Bleak-Hearted", "Garna, Bloodfist of Keld", "Grand Nagus Zek", "High-Society Hunter", "Koll, the Forgemaster", "Liesa, Forgotten Archangel", "Overgrowth Elemental", "Pitiless Plunderer", "Poison-Tip Archer", "Sifter of Skulls", "Ugl\u00fak of the White Hand"]);
  var DIE = /whenever (?:another|one or more other) (nontoken )?creatures?( you control)? (?:dies|die)(?: or is put into exile)?,\s*([^\n]+)/i;
  var busy = 0;
  function died(dead) {
    [G.you, G.ai].forEach(function (P) {
      var foe = P === G.you ? G.ai : G.you;
      P.bf.slice().forEach(function (src) {
        if (!src.card || DIE_OK.has(src.card.name)) return;
        var m = String(src.card.oracle || '').match(DIE);
        if (!m) return;
        var list = dead.filter(function (d) { return d.x !== src && !(m[2] && d.P !== P) && !(m[1] && d.x.token); });
        if (!list.length) return;
        var eff = m[3].trim(), turn = G.turnNo + ':' + G.turn;
        if (/triggers only once each turn/i.test(eff)) { if (src._dieTurn === turn) return; src._dieTurn = turn; }
        if (/one or more/i.test(m[0])) list = list.slice(0, 1);
        list.forEach(function (d) {
          var e = eff.toLowerCase(), g;
          if (/^you may|endures|if it had a \+1\/\+1 counter/.test(e) && !(/if it had/.test(e) && d.x.ctr > 0)) return;
          if (/you gain life equal to its toughness/.test(e)) P.life += Math.max(0, thOf(d.x));
          else if (/^draw a card/.test(e)) draw(P, 1);
          else if (/^(scry|surveil)/.test(e)) { if (/counter/.test(e)) addCtr(src, 1); }
          else if (/connives/.test(e)) { draw(P, 1); if (P.hand.length) P.gy.push(P.hand.pop()); addCtr(src, 1); }
          else {
            resolve(P, src, d.x, eff.replace(/^if it had[^,]*,\s*/i, '').replace(/\bon it\b/i, 'on this creature'));
            if ((g = e.match(/and you gain (\d+) life/))) P.life += +g[1];
            return;
          }
          logLine(src.card.name + ': ' + eff, side(P));
        });
      });
    });
    if (typeof checkLife === 'function') checkLife();
  }
  /* se compara la mesa antes y despues: muerta = ya no esta y ha ido al cementerio (o era ficha) */
  function watch(fn) {
    return function () {
      if (busy || !G || !G.you) return fn.apply(this, arguments);
      var before = [];
      [G.you, G.ai].forEach(function (P) {
        P.bf.forEach(function (x) { if (crea(x)) before.push({ P: P, x: x, gy: P.gy.length, lethal: x.dmg >= thOf(x) }); });
      });
      busy++;
      var r;
      try { r = fn.apply(this, arguments); } finally { busy--; }
      var dead = before.filter(function (d) {
        return d.P.bf.indexOf(d.x) < 0 && (d.x.token ? d.lethal : d.P.gy.length > d.gy && d.P.gy.indexOf(d.x.name) >= 0);
      });
      if (dead.length) { died(dead); checkDeaths(); }
      return r;
    };
  }
  checkDeaths = watch(checkDeaths);
  applySpell = watch(applySpell);
  resolveCombat = watch(resolveCombat);

  var trig = applyTrigger;
  applyTrigger = function (P, perm, kind) {
    var r = trig.apply(this, arguments);
    if (kind === 'etb') { expire(); entered(P, perm); }
    return r;
  };
  var spawn = spawnToken;
  spawnToken = function (P, spec) {
    var x = spawn.apply(this, arguments);
    if (x) entered(P, x);
    return x;
  };
  var paint = renderBoard;
  renderBoard = function () { if (temp.length) expire(); return paint.apply(this, arguments); };
})();
