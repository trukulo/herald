/* ===== Mejoras de la IA (el tablero único) =====
   Capa compartida: no toca el motor, solo envuelve (o sustituye) funciones globales.

   1. Red de seguridad: el turno de la IA (y el piloto automático) ya no puede
      quedarse colgado. Si la promesa del turno rechaza, se anota y el turno se
      cierra; si pasan 30 s sin avanzar, el vigilante lo cierra igualmente.
   2. Dificultad real: fácil lanza al azar y deja maná sin usar, normal juega con
      la puntuación de texto, difícil aprovecha el maná y no malgasta el removal.
   5. Combate con cuentas: bloqueos dobles, iniciativa, toque mortal, arrollar y
      daño de comandante, con una única implementación de atacar/bloquear.
   9. Piloto automático completo: usa las habilidades activadas igual que la IA y
      elige los atacantes con el mismo criterio.
  10. Mulligan de la IA por calidad de mano, no solo por contar tierras.
  13. Banco de pruebas: `__aiTest()` con posiciones montadas a mano.
*/
(function(){
  'use strict';

  /* ---------- ayudas ---------- */
  function g(){ return (typeof G !== 'undefined' && G) ? G : null; }
  function num(n){ return (typeof n === 'number' && isFinite(n)) ? n : 0; }
  function pow(x){ try { return typeof pwOf === 'function' ? num(pwOf(x)) : num(x && x.pow); } catch (e){ return 0; } }
  function tou(x){ try { return typeof thOf === 'function' ? num(thOf(x)) : num(x && x.tou); } catch (e){ return 0; } }
  function hid(x, k){
    try { return typeof hasKw === 'function' ? !!hasKw(x, k) : false; } catch (e){ return false; }
  }
  function isCrea(x){ try { return typeof isCreature === 'function' ? !!isCreature(x) : false; } catch (e){ return false; } }
  function awake(x){ return isCrea(x) && !x.tapped; }
  function oracleOf(c){ return String((c && (c.oracle || c.text)) || '').toLowerCase(); }
  function costG(c){ try { return (costOf(c) || {}).generic || 0; } catch (e){ return (c && c.cmc) || 0; } }
  var REMOVAL = /destroy target|exile target|counter target|deals? \d+ damage/;

  function diffFor(P){
    var s = g();
    if (!s || !s.ai || P !== s.ai) return 'normal';   /* el piloto juega normal */
    return s.diff || 'normal';
  }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

  /* ---------- 1 · red de seguridad ---------- */
  var GUARD = { limit: 30, since: 0, forced: 0, timer: 0 };

  function aiTurnOpen(){
    var s = g();
    return !!(s && s.you && !s.over && s.turn === 'ai' && !s.pending);
  }

  function installGuard(){
    if (typeof finishAiTurn === 'function' && !finishAiTurn.__guarded){
      var baseFinish = finishAiTurn;
      /* solo cierra si de verdad es el turno de la IA: una llamada tardía de un
         aiTurn que ya se dio por perdido no puede cerrar dos turnos */
      finishAiTurn = function(){
        var s = g();
        if (!s || s.turn !== 'ai') return;
        var r = baseFinish.apply(this, arguments);
        GUARD.since = 0;
        return r;
      };
      finishAiTurn.__guarded = true;
    }

    if (typeof aiTurn === 'function' && !aiTurn.__guarded){
      var baseTurn = aiTurn;
      aiTurn = async function(){
        /* el reloj del vigilante arranca con el turno de verdad, no con el
           primer tick: en una pestaña en segundo plano los timers se congelan */
        if (!GUARD.since) GUARD.since = Date.now();
        try { return await baseTurn.apply(this, arguments); }
        catch (e){
          console.error('aiTurn: el turno de la IA ha fallado', e);
          if (aiTurnOpen() && typeof finishAiTurn === 'function') finishAiTurn();
        }
      };
      aiTurn.__guarded = true;
    }

    /* con marca de tiempo: una pestaña en segundo plano congela el setInterval,
       pero al volver se dispara igual (y el reloj no se pierde) */
    GUARD.tick = function(){
      if (!aiTurnOpen()){ GUARD.since = 0; return; }
      var now = Date.now();
      if (!GUARD.since){ GUARD.since = now; return; }
      if (now - GUARD.since < GUARD.limit * 1000) return;
      GUARD.since = 0;
      GUARD.forced++;
      console.error('Turno de la IA bloqueado ' + GUARD.limit + ' s: se cierra el turno');
      try { if (typeof finishAiTurn === 'function') finishAiTurn(); } catch (e){ console.error(e); }
    };
    if (!GUARD.timer){
      GUARD.timer = setInterval(GUARD.tick, 1000);
      document.addEventListener('visibilitychange', GUARD.tick);
    }
  }
  window.__aiGuard = GUARD;

  /* ---------- 5 · combate con cuentas ---------- */
  function mkFighter(p){
    return { p: p, pow: pow(p), tou: tou(p), dmg: 0, dead: false,
      fs: hid(p, 'first strike') || hid(p, 'double strike'),
      ds: hid(p, 'double strike'), dt: hid(p, 'deathtouch'),
      ind: hid(p, 'indestructible'), tr: hid(p, 'trample') };
  }

  /* Un atacante contra uno o varios bloqueadores, con iniciativa, doble golpe,
     toque mortal, arrollar e indestructible. Devuelve quién muere y qué daño
     llega al jugador (el exceso de arrollar). */
  function fight(a, bs){
    var A = mkFighter(a);
    var B = (bs || []).filter(Boolean).map(mkFighter);
    var toPlayer = 0;
    function step(first){
      var live = B.filter(function(x){ return !x.dead; });
      var aHits = !A.dead && (first ? A.fs : (!A.fs || A.ds));
      if (aHits){
        var left = A.pow;
        live.forEach(function(x){
          if (left <= 0) return;
          var need = A.dt ? 1 : Math.max(0, x.tou - x.dmg);
          var give = Math.min(left, need);
          if (give > 0){ left -= give; x.dmg += give; if (A.dt) x.dmg = Math.max(x.dmg, x.tou); }
          if (x.dmg >= x.tou && !x.ind) x.dead = true;
        });
        if (A.tr && left > 0) toPlayer += left;
      }
      live.forEach(function(x){
        var acts = first ? x.fs : (!x.fs || x.ds);
        if (!acts || A.dead) return;
        A.dmg += x.pow;
        if (x.dt) A.dmg = Math.max(A.dmg, A.tou);
        if (A.dmg >= A.tou && !A.ind) A.dead = true;
      });
    }
    step(true);
    step(false);
    return {
      toPlayer: toPlayer,
      attackerDied: A.dead,
      killed: B.filter(function(x){ return x.dead; }).map(function(x){ return x.p; }),
      blockersDied: B.length > 0 && B.every(function(x){ return x.dead; })
    };
  }

  /* ¿Cuánto vale bloquear con `bs` a `a`? Positivo = bueno para quien defiende. */
  function blockValue(a, bs, life){
    var r = fight(a, bs);
    var s = 0;
    if (r.attackerDied) s += 50;
    s -= r.killed.length * 7;                    /* perder bloqueadores cuesta */
    s += Math.min(20, r.toPlayer === 0 ? 20 : -2 * r.toPlayer);
    if (!r.attackerDied && r.toPlayer >= life) s += 30;   /* era letal: frena */
    bs.forEach(function(b){ s += pow(b) * 0.2 + tou(b) * 0.2; });
    return s;
  }

  /* Reparto de bloqueos: primero lo gordo, dobles cuando uno solo no basta. */
  function planBlocks(attackers, defP, diff){
    var blocks = {};
    var free = (defP.bf || []).filter(awake);
    var taken = {};
    var life = num(defP.life) || 1;
    var hard = diff === 'hard';
    var list = (attackers || []).slice().sort(function(x, y){ return pow(y) - pow(x); });

    list.forEach(function(a){
      var open = free.filter(function(b){ return !taken[b.id]; });
      var fly = hid(a, 'flying');
      var menace = hid(a, 'menace');
      var cannot = hid(a, 'unblockable') || hid(a, 'fear') || hid(a, 'intimidate');
      var legal = open.filter(function(b){
        if (hid(b, "can't block")) return false;
        if (fly && !(hid(b, 'flying') || hid(b, 'reach'))) return false;
        return true;
      });
      if (cannot || !legal.length) return;
      if (menace && legal.length < 2) return;

      /* una sola criatura */
      var best = null;
      legal.forEach(function(b){
        var s = blockValue(a, [b], life);
        if (!best || s > best.s) best = { s: s, bs: [b] };
      });

      /* dos, cuando una no lo mata y su daño duele */
      var dangerous = pow(a) >= 3 || pow(a) >= life;
      if (dangerous && legal.length >= 2 && !(best && fight(a, best.bs).attackerDied)){
        for (var i = 0; i < legal.length && !(best && best.dbl); i++){
          for (var j = i + 1; j < legal.length; j++){
            var pair = [legal[i], legal[j]];
            var killed = fight(a, pair).attackerDied;
            if (!killed) continue;
            var s2 = blockValue(a, pair, life);
            if (!best || s2 > best.s) best = { s: s2, bs: pair, dbl: true };
            break;
          }
        }
      }
      if (!best) return;

      var lethal = pow(a) >= life;
      var worth = best.dbl || (best.s >= 14) || lethal;
      /* chump-block: solo si la vida está muy justa (difícil) */
      if (!worth && hard && life <= 5 && legal.length) worth = true;
      if (!worth) return;
      blocks[a.id] = best.bs.length > 1 ? best.bs.map(function(b){ return b.id; }) : best.bs[0].id;
      best.bs.forEach(function(b){ taken[b.id] = true; });
    });
    return blocks;
  }

  /* Un único criterio de ataque para la IA y para el piloto automático. */
  function planAttackers(P, defP){
    var can = (P.bf || []).filter(function(x){ return awake(x) && !x.summoning && !hid(x, 'defender'); });
    if (!can.length) return [];
    var diff = diffFor(P);
    if (diff === 'easy') return can.filter(function(){ return Math.random() < 0.6; });
    var blockers = (defP.bf || []).filter(awake);
    if (!blockers.length) return can;
    var wall = blockers.reduce(function(m, b){ return Math.max(m, tou(b)); }, 0);
    var bestPow = blockers.reduce(function(m, b){ return Math.max(m, pow(b)); }, 0);
    /* el comandante que pega a 21 acumula daño de comandante: siempre entra */
    var cmdName = P.cmd && P.cmd.name;
    var out = can.filter(function(a){
      if (cmdName && a.name === cmdName && (P.cmdDmg || 0) >= 18) return true;
      if (hid(a, 'flying') || hid(a, 'menace') || hid(a, 'unblockable') || hid(a, 'trample')) return true;
      if (pow(a) >= wall) return true;                       /* mata lo que le pongan */
      var r = fight(a, blockers);
      return r.toPlayer > 0;                                  /* pasa algo de daño */
    });
    /* provocada: debe atacar si puede, aunque el combate no le favorezca */
    var st = g();
    var turnNo = st && st.turnNo;
    can.forEach(function(a){
      if (a._goaded && (!a._goadedTurn || turnNo - a._goadedTurn <= 1) && out.indexOf(a) < 0) out.push(a);
    });
    return out;
  }

  /* ---------- IA: usar habilidades activadas (punto 9) ---------- */
  var abilityHook = null;   /* lo rellena el tablero si expone aiUseAbilities */

  function useAbilities(P){
    if (abilityHook) { try { abilityHook(P); } catch (e){} }
  }

  /* ---------- turnos del piloto (punto 9) ---------- */
  async function playYouTurn(){
    var s = g();
    if (!s || s.over || s.turn !== 'you' || s.phase !== 'main1') return;
    var P = s.you;
    s.selected.clear();
    var li = typeof aiBestLand === 'function' ? aiBestLand(P) : -1;
    if (li >= 0){ playFromHand(P, li, false); renderBoard(); await wait(700); }
    await aiCast(P, 8);
    useAbilities(P);
    await wait(400);
    if (s.over) return;
    beginCombat();
    var chosen = planAttackers(P, s.ai);
    chosen.forEach(function(c){ s.selected.add(c.id); });
    renderBoard();
    await wait(300);
    if (s.over) return;
    if (s.selected.size) await attackStep(); else { s.phase = 'main2'; renderPhase(); }
    await wait(350);
    endTurn();
  }

  /* ---------- IA: turno de ataque (punto 5) ---------- */
  async function aiAttackTurn(P, defP){
    var s = g();
    var chosen = planAttackers(P, defP);
    if (!chosen.length) return false;
    logLine(t('game.attackAI', { p: P.name, l: chosen.map(function(a){ return cardName(a.card); }).join(', ') }), P === s.you ? 'you' : 'ai');
    chosen.forEach(function(a){ applyTrigger(P, a, 'attack'); });
    if (defP === s.you && !s.auto && (s.you.bf || []).some(awake)){
      startBlocks(chosen);
      return true;
    }
    var blocks = defP === s.you ? aiBlocks(chosen, s.you, P) : {};
    var life = defP === s.you ? document.querySelector('#jLifeYou') : document.querySelector('#jLifeAi');
    chosen.forEach(function(a, i){
      setTimeout(function(){
        var el = document.querySelector((defP === s.you ? '#jAiBf' : '#jYouBf') + ' .bcard[data-perm="' + a.id + '"]');
        if (!el) return;
        el.classList.add('lunge');
        setTimeout(function(){ el.classList.remove('lunge'); }, 520);
        if (life && typeof jarrow === 'function'){
          var r = el.getBoundingClientRect(), tr = life.getBoundingClientRect();
          jarrow(r.left + r.width / 2, r.top + r.height / 2, tr.left + tr.width / 2, tr.top + tr.height / 2, '#ff7a5a');
        }
      }, i * 90);
    });
    await wait(460);
    resolveCombat(P, defP, chosen, blocks);
    return false;
  }

  /* ---------- 10 · mulligan por calidad de mano ---------- */
  function handScore(P){
    var hand = (P.hand || []).slice();
    var lands = 0, cheap = 0, spells = 0, colors = {};
    hand.forEach(function(n){
      var c = cardOfSafe(n) || {};
      if (c.land){ lands++; return; }
      spells++;
      if ((c.cmc || 0) <= 3) cheap++;
      String(c.mana || '').replace(/\{([WUBRG])\}/g, function(m, k){ colors[k] = (colors[k] || 0) + 1; });
    });
    var s = 0;
    if (lands >= 2 && lands <= 4) s += 40;
    else if (lands === 1 || lands === 5) s += 14;
    else s -= 35;
    if (cheap >= 2) s += 25; else if (cheap === 1) s += 10; else s -= 12;
    if (spells >= 4) s += 8;
    /* fuentes del color que pide la mano */
    var src = {};
    (P.bf || []).filter(function(x){ return typeof isLand === 'function' && isLand(x); })
      .forEach(function(x){
        try { (manaUnits(x) || []).flat().forEach(function(k){ src[k] = (src[k] || 0) + 1; }); } catch (e){}
      });
    Object.keys(colors).forEach(function(k){ if (!src[k] && colors[k] >= 2) s -= 6; });
    return s;
  }

  /* ---------- instalación ---------- */
  function whenReady(){
    grabAbilityHook();
    try {
      /* --- tierras --- */
      if (typeof aiBestLand === 'function' && !aiBestLand.__upgraded){
        aiBestLand = function(P){
          var hand = (P.hand || []).map(function(n, i){ return { n: n, i: i, c: cardOfSafe(n) }; })
            .filter(function(x){ return x.c && x.c.land; });
          if (!hand.length) return -1;
          if (diffFor(P) === 'easy') return hand[Math.floor(Math.random() * hand.length)].i;
          var demand = {};
          (P.hand || []).forEach(function(n){
            var c = cardOfSafe(n);
            String(c && c.mana || '').replace(/\{([WUBRG])\}/g, function(m, k){ demand[k] = (demand[k] || 0) + 1; });
          });
          var played = {};
          (P.bf || []).filter(function(x){ return typeof isLand === 'function' && isLand(x); }).forEach(function(x){
            try { (manaUnits(x) || []).flat().forEach(function(k){ played[k] = (played[k] || 0) + 1; }); } catch (e){}
          });
          hand.sort(function(a, b){
            var score = function(l){
              var colors = Array.isArray(l.c.ci) ? l.c.ci : (l.c.colors || []);
              var s = 0;
              colors.forEach(function(k){ s += (demand[k] || 0) * 3 - (played[k] || 0); });
              if (l.c.basic) s += 1;
              return s;
            };
            return score(b) - score(a);
          });
          return hand[0].i;
        };
        aiBestLand.__upgraded = true;
      }

      /* --- hechizos --- */
      if (typeof aiCast === 'function' && !aiCast.__upgraded){
        aiCast = async function(P, max){
          var casts = 0;
          var diff = diffFor(P);
          var own = P === G.you ? G.you : G.ai;
          var foe = own === G.you ? G.ai : G.you;
          try {
            for (var k = 0; k < (max || 8); k++){
              var opts = (P.hand || []).map(function(n, i){ return { n: n, i: i, c: cardOfSafe(n) }; })
                .filter(function(x){ return x.c && !x.c.land && canPay(P, costOf(x.c), 0); });
              if (!opts.length) break;
              var pick = null;
              if (diff === 'easy'){
                if (Math.random() < 0.4) break;
                pick = opts[Math.floor(Math.random() * opts.length)];
              } else {
                if (diff === 'hard'){
                  var big = foe.bf.some(function(x){ return isCrea(x) && pow(x) >= 3; });
                  if (!big){
                    var keep = opts.filter(function(o){ return !REMOVAL.test(oracleOf(o.c)); });
                    if (!keep.length) break;
                    opts = keep;
                  }
                }
                var rank = function(c){
                  var o = oracleOf(c);
                  var s = 0;
                  if (REMOVAL.test(o) && foe.bf.some(isCrea)) s += 38;
                  if (/search your library|draw|scry|surveil/.test(o)) s += 16;
                  if (/creature/.test(c.type || '')) s += 18 + pow({ card: c, pow: c.pow || 0, a: 0, b: 0, tou: c.tou || 0 });
                  if (/ramp|add \{|treasure|search .*basic land/.test(o)) s += 22;
                  if (/\+1\/\+1 counter|gets \+/.test(o)) s += 12;
                  if (/board wipe|destroy all|each creature/.test(o)) s += 10;
                  s -= Math.max(0, (c.cmc || 0) - 4) * 2;
                  return s;
                };
                opts.sort(function(a, b){
                  var d = rank(b.c) - rank(a.c);
                  if (!d && diff === 'hard') return costG(b.c) - costG(a.c);
                  return d;
                });
                pick = opts[0];
              }
              if (!playFromHand(P, pick.i, false)) break;
              casts++;
              if (typeof renderBoard === 'function') renderBoard();
              await wait(diff === 'easy' ? 900 : 700);
            }
            if (P.cmd && !P.bf.some(function(x){ return x.name === P.cmd.name; }) &&
                canPay(P, costOf(cardOfSafe(P.cmd.name)), P.cmdCount * 2)){
              if (playFromHand(P, -1, true)){ casts++; await wait(700); }
            }
          } catch (e){ console.error('aiCast: no se pudo lanzar una carta', e); }
          useAbilities(P);
          return casts;
        };
        aiCast.__upgraded = true;
      }

      /* --- bloqueos --- */
      if (typeof aiBlocks === 'function' && !aiBlocks.__upgraded){
        var baseBlocks = aiBlocks;
        aiBlocks = function(attackers, defP, atkP){
          var diff = diffFor(defP);
          if (diff === 'easy') return baseBlocks(attackers, defP, atkP) || {};
          return planBlocks(attackers, defP, diff);
        };
        aiBlocks.__upgraded = true;
      }

      /* --- ataque de la IA --- */
      if (typeof aiAttack === 'function' && !aiAttack.__ai2){
        aiAttack = async function(P, defP){ return aiAttackTurn(P, defP); };
        aiAttack.__ai2 = true;
      }

      /* --- piloto automático del jugador --- */
      if (typeof autoPlayYou === 'function' && !autoPlayYou.__ai2){
        autoPlayYou = async function(){
          try { return await playYouTurn(); }
          catch (e){
            console.error('autoPlayYou: el piloto automático ha fallado', e);
            var s = g();
            if (s && !s.over && s.turn === 'you' && s.phase !== 'end' && typeof endTurn === 'function') endTurn();
          }
        };
        autoPlayYou.__ai2 = true;
      }

      /* --- mulligan de la IA --- */
      if (typeof aiMulligan === 'function' && !aiMulligan.__ai2){
        aiMulligan = function(){
          var s = g();
          if (!s || !s.ai) return;
          var P = s.ai, k = 0;
          var easy = diffFor(P) === 'easy';
          while ((easy ? (P.hand.filter(function(n){ return (cardOfSafe(n) || {}).land; }).length < 2 ||
                           P.hand.filter(function(n){ return (cardOfSafe(n) || {}).land; }).length > 5)
                       : handScore(P) < 40) && k < 3){
            k++;
            P.lib = shuffle(P.lib.concat(P.hand.splice(0)));
            draw(P, 7);
          }
          var nb = Math.max(0, k);
          for (var i = 0; i < nb; i++){
            var hand = P.hand;
            var lands = hand.filter(function(n){ return (cardOfSafe(n) || {}).land; });
            var worst;
            if (lands.length > 4) worst = lands[0];
            else worst = hand.slice().sort(function(a, b){ return ((cardOfSafe(b) || {}).cmc || 0) - ((cardOfSafe(a) || {}).cmc || 0); })[0];
            var at = hand.indexOf(worst);
            if (at < 0) break;
            P.lib.push(hand.splice(at, 1)[0]);
          }
          if (typeof logLine === 'function' && nb) logLine(t('game.mullCount', { n: nb }) || ('IA mulligan ' + nb), 'ai');
        };
        aiMulligan.__ai2 = true;
      }

      installGuard();
    } catch (e){ console.error('AI upgrade failed', e); }
  }

  /* la capa puede heredar el gancho de habilidades del tablero si existe */
  function grabAbilityHook(){
    try {
      if (typeof window.aiUseAbilities === 'function'){ abilityHook = window.aiUseAbilities; return; }
    } catch (e){}
  }

  /* ---------- 13 · banco de pruebas ---------- */
  function mkPerm(id, name, p, t, kws){
    return { id: id, name: name, tapped: false, summoning: false, dmg: 0, a: 0, b: 0,
      pow: p, tou: t, card: { name: name, creature: true, land: false, kw: kws || [], type: 'Creature', cmc: 2 } };
  }

  window.__aiTest = function(){
    var out = [];
    var add = function(n, ok, got){ out.push({ n: n, ok: !!ok, i: got }); };
    var s = g();
    if (!s || !s.you) return [{ n: 'partida en curso', ok: false, i: 'sin G.you' }];

    /* 1 · 3/3 contra dos 2/2: se bloquea con las dos y el atacante muere */
    var a1 = mkPerm(901, 'Atacante 3/3', 3, 3);
    var d1 = { life: 20, bf: [mkPerm(902, 'B1', 2, 2), mkPerm(903, 'B2', 2, 2)] };
    var b1 = planBlocks([a1], d1, 'normal');
    add('doblo bloqueo con dos 2/2 a un 3/3', b1[a1.id] && b1[a1.id].length === 2, JSON.stringify(b1[a1.id]));
    add('el 3/3 muere en ese bloqueo', fight(a1, d1.bf).attackerDied, fight(a1, d1.bf).attackerDied);

    /* 2 · toque mortal contra un 7/7: basta uno */
    var a2 = mkPerm(904, 'Grande 7/7', 7, 7);
    var d2 = { life: 20, bf: [mkPerm(905, 'Tocamuerte 2/2', 2, 2, ['deathtouch']), mkPerm(906, 'Relleno', 1, 1)] };
    var b2 = planBlocks([a2], d2, 'normal');
    var two2 = Array.isArray(b2[a2.id]) ? b2[a2.id].length : (b2[a2.id] ? 1 : 0);
    add('con toque mortal bloquea con una sola', two2 === 1 && b2[a2.id] === 905, JSON.stringify(b2[a2.id]));

    /* 3 · arrollar 4/4 contra bloqueador 1/1: pasan 3 */
    var r3 = fight(mkPerm(907, 'Arrolla 4/4', 4, 4, ['trample']), [mkPerm(908, 'B 1/1', 1, 1)]);
    add('arrollar contra 1/1 pasa 3', r3.toPlayer === 3, r3.toPlayer);

    /* 4 · iniciativa: 2/2 con iniciativa mata a un 2/2 sin recibir */
    var r4 = fight(mkPerm(909, 'Iniciativa 2/2', 2, 2, ['first strike']), [mkPerm(910, 'Normal 2/2', 2, 2)]);
    add('iniciativa mata sin morir', r4.attackerDied === false && r4.killed.length === 1, r4);

    /* 5 · menaza: no se bloquea con una sola */
    var a5 = mkPerm(911, 'Menaza 2/2', 2, 2, ['menace']);
    var d5 = { life: 20, bf: [mkPerm(912, 'B 3/3', 3, 3)] };
    add('menaza no se bloquea con una', !planBlocks([a5], d5, 'normal')[a5.id], 'ok');

    /* 6 · volar: solo bloquea quien vuela */
    var a6 = mkPerm(913, 'Volador 2/2', 2, 2, ['flying']);
    var d6 = { life: 20, bf: [mkPerm(914, 'Sin volar 5/5', 5, 5), mkPerm(915, 'Volador 3/3', 3, 3, ['flying'])] };
    var b6 = planBlocks([a6], d6, 'normal');
    add('flying solo lo bloquea un volador', b6[a6.id] === 915, JSON.stringify(b6[a6.id]));

    /* 7 · letal en la mesa: bloquea aunque muera */
    var a7 = mkPerm(916, 'Letal 6/6', 6, 6);
    var d7 = { life: 5, bf: [mkPerm(917, 'Pequeño 1/1', 1, 1)] };
    var b7 = planBlocks([a7], d7, 'hard');
    add('con la vida a 5 bloquea al 6/6', !!b7[a7.id], JSON.stringify(b7[a7.id]));

    /* 8 · el comandante a 18 de daño entra siempre */
    var P8 = { bf: [mkPerm(918, 'Cmdr 2/2', 2, 2), mkPerm(919, 'Relleno 1/1', 1, 1)], cmd: { name: 'Cmdr 2/2' }, cmdDmg: 18 };
    P8.bf[0].name = 'Cmdr 2/2';
    var def8 = { life: 20, bf: [mkPerm(920, 'Muro 5/5', 5, 5)] };
    var ch8 = planAttackers(P8, def8);
    add('comandante a 18 ataca igual', ch8.some(function(x){ return x.id === 918; }), ch8.map(function(x){ return x.name; }));

    /* 9 · ataque normal evita chocar contra un muro */
    var P9 = { bf: [mkPerm(921, '2/2', 2, 2)], cmd: null };
    var def9 = { life: 20, bf: [mkPerm(922, 'Muro 4/4', 4, 4)] };
    add('un 2/2 no ataca a un 4/4', planAttackers(P9, def9).length === 0, planAttackers(P9, def9).length);

    /* 10 · calidad de mano: 3 tierras y dos baratas puntúa más que 0 tierras */
    var good = { hand: ['Forest', 'Forest', 'Island', 'Llanowar Elves', 'Opt', 'Divination', 'Hill Giant'], bf: [] };
    var bad = { hand: ['Llanowar Elves', 'Opt', 'Divination', 'Hill Giant', 'Opt', 'Divination', 'Hill Giant'], bf: [] };
    add('mano con 3 tierras puntúa más', handScore(good) > handScore(bad), handScore(good) + ' vs ' + handScore(bad));

    return out;
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(whenReady, 100);
  else document.addEventListener('DOMContentLoaded', function(){ setTimeout(whenReady, 100); });
  window.__aiUpgrade = { active: true, version: '20261129h' };
})();
