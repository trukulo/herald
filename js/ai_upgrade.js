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
  function wait(ms){
    /* el banco de partidas (js/battle_test.js) juega sin esperas */
    if (typeof window !== 'undefined' && window.__simFast) return Promise.resolve();
    return new Promise(function(r){ setTimeout(r, ms); });
  }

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

  /* Quién puede bloquear legalmente a `a` de entre `open` (vuelo, alcance, amenaza, no se puede bloquear). */
  function legalFor(a, open){
    if (hid(a, 'unblockable') || hid(a, 'fear') || hid(a, 'intimidate')) return [];
    var fly = hid(a, 'flying');
    var l = (open || []).filter(function(b){
      if (hid(b, "can't block")) return false;
      if (fly && !(hid(b, 'flying') || hid(b, 'reach'))) return false;
      return true;
    });
    if (hid(a, 'menace') && l.length < 2) return [];
    return l;
  }
  /* Valor aproximado de una criatura: coste y tamaño. Sirve para decidir si un cambio compensa. */
  function worthOf(x){ return (((x && x.card && x.card.cmc) || 0) * 2) + pow(x) + tou(x); }
  function sumPow(list){ return (list || []).reduce(function(s, x){ return s + pow(x); }, 0); }

  /* Reparto de bloqueos con reglas sencillas:
       1. bloquea si mata al atacante o no pierde nada (como antes);
       2. NO regala un bloqueador que muere sin matar, salvo que la vida corra peligro;
       3. red de supervivencia: si lo que queda sin bloquear mata (o casi), se bloquea a los
          más gordos con la criatura menos valiosa, aunque sea un chump-block. */
  function planBlocks(attackers, defP, diff){
    var blocks = {};
    var free = (defP.bf || []).filter(awake);
    var taken = {};
    var life = num(defP.life) || 1;
    var hard = diff === 'hard';
    var list = (attackers || []).slice().sort(function(x, y){ return pow(y) - pow(x); });
    var lifeAfter = life - sumPow(list);        /* vida si no se bloquea nada */

    list.forEach(function(a){
      var open = free.filter(function(b){ return !taken[b.id]; });
      var legal = legalFor(a, open);
      if (!legal.length) return;
      /* Amenaza (CR 702.110): solo puede bloquearlo un grupo de dos o más; un bloqueador suelto es ilegal */
      var menace = typeof hasKw === 'function' && hasKw(a, 'menace');
      if (menace && legal.length < 2) return;

      /* una sola criatura */
      var best = null;
      if (!menace) legal.forEach(function(b){
        var s = blockValue(a, [b], life);
        if (!best || s > best.s) best = { s: s, bs: [b] };
      });

      /* dos, cuando una no lo mata y su daño duele (contra amenaza, siempre en pareja) */
      var dangerous = pow(a) >= 3 || pow(a) >= life;
      if ((dangerous || menace) && legal.length >= 2 && !(best && fight(a, best.bs).attackerDied)){
        for (var i = 0; i < legal.length && !(best && best.dbl); i++){
          for (var j = i + 1; j < legal.length; j++){
            var pair = [legal[i], legal[j]];
            var killed = fight(a, pair).attackerDied;
            if (!killed && !(menace && pow(a) >= life)) continue;   /* amenaza letal: se bloquea aunque no lo mate */
            var s2 = blockValue(a, pair, life);
            if (!best || s2 > best.s) best = { s: s2, bs: pair, dbl: true };
            break;
          }
        }
      }
      if (!best) return;

      var r = fight(a, best.bs);
      var losing = !r.attackerDied && r.killed.length > 0;   /* mi bloqueador muere y el atacante no */
      var lethal = pow(a) >= life;
      var worth = best.dbl || lethal || (best.s >= 14 && (!losing || lifeAfter <= 6));
      /* chump-block: solo si la vida está muy justa (difícil) */
      if (!worth && hard && life <= 5 && legal.length) worth = true;
      if (!worth) return;
      blocks[a.id] = best.bs.length > 1 ? best.bs.map(function(b){ return b.id; }) : best.bs[0].id;
      best.bs.forEach(function(b){ taken[b.id] = true; });
    });

    /* red de supervivencia */
    var unblocked = list.filter(function(a){ return !blocks[a.id]; });
    var dmg = sumPow(unblocked);
    var guard = 12;
    while (dmg >= life && guard-- > 0){
      var open2 = free.filter(function(b){ return !taken[b.id]; });
      if (!open2.length) break;
      var cand = null;
      unblocked.slice().sort(function(x, y){ return pow(y) - pow(x); }).some(function(a){
        var legal2 = legalFor(a, open2).slice().sort(function(x, y){ return worthOf(x) - worthOf(y); });
        if (!legal2.length) return false;
        cand = { a: a, bs: hid(a, 'menace') ? legal2.slice(0, 2) : [legal2[0]] };
        return true;
      });
      if (!cand) break;
      blocks[cand.a.id] = cand.bs.length > 1 ? cand.bs.map(function(b){ return b.id; }) : cand.bs[0].id;
      cand.bs.forEach(function(b){ taken[b.id] = true; });
      unblocked = unblocked.filter(function(x){ return x !== cand.a; });
      dmg -= pow(cand.a);
    }
    return blocks;
  }

  /* ¿Merece la pena atacar con `a` sabiendo lo que pueden poner delante? */
  function attackOk(a, blockers){
    var legal = legalFor(a, blockers);
    if (!legal.length) return true;                            /* nadie puede bloquearlo */
    var wa = worthOf(a);
    for (var i = 0; i < legal.length; i++){
      var r = fight(a, [legal[i]]);
      /* muere: solo vale un cambio en el que también cae lo suyo y no vale más que lo mío */
      if (r.attackerDied && !(r.blockersDied && wa <= worthOf(legal[i]))) return false;
    }
    if (legal.length >= 2){                                    /* bloqueo doble de los dos más fuertes */
      var two = legal.slice().sort(function(x, y){ return pow(y) - pow(x); }).slice(0, 2);
      var r2 = fight(a, two);
      var got = r2.killed.reduce(function(s, x){ return s + worthOf(x); }, 0);
      if (r2.attackerDied && got < wa) return false;
    }
    return true;
  }

  /* Contraataque: si lo que tiene el rival me mataría aunque bloquee con lo que se queda en casa,
     se dejan en casa los atacantes más flojos hasta estar a salvo. */
  function keepHome(P, defP, out){
    if (typeof P.life !== 'number') return out;
    var myLife = P.life;
    var threats = (defP.bf || []).filter(function(x){ return isCrea(x) && !hid(x, 'defender'); })
      .map(pow).sort(function(x, y){ return y - x; });
    if (!threats.length || !out.length) return out;
    var total = threats.reduce(function(s, n){ return s + n; }, 0);
    var chosen = out.slice().sort(function(x, y){ return pow(y) - pow(x); });   /* fuertes primero */
    var staying = function(){
      var sel = {};
      chosen.forEach(function(c){ if (!hid(c, 'vigilance')) sel[c.id] = true; });
      return (P.bf || []).filter(function(x){ return awake(x) && !sel[x.id]; }).length;
    };
    var exposed = function(){
      var absorbed = threats.slice(0, staying()).reduce(function(s, n){ return s + n; }, 0);
      return total - absorbed;
    };
    while (chosen.length && exposed() >= myLife - 2) chosen.pop();               /* el más flojo se queda */
    return chosen;
  }

  /* Un único criterio de ataque para la IA y para el piloto automático. */
  function planAttackers(P, defP){
    var can = (P.bf || []).filter(function(x){ return awake(x) && !x.summoning && !hid(x, 'defender'); });
    if (!can.length) return [];
    var diff = diffFor(P);
    if (diff === 'easy') return can.filter(function(){ return Math.random() < 0.6; });
    var blockers = (defP.bf || []).filter(awake);
    var life = num(defP.life) || 1;
    var out;
    if (!blockers.length){
      out = can.slice();
    } else {
      /* golpe final: aunque bloqueen lo mejor posible, ¿pasa daño letal? */
      var evasive = [], rest = [];
      can.forEach(function(a){ (legalFor(a, blockers).length ? rest : evasive).push(a); });
      rest.sort(function(x, y){ return pow(y) - pow(x); });
      var through = sumPow(evasive) + sumPow(rest.slice(blockers.length));
      if (through >= life) return can;

      /* el comandante que pega a 21 acumula daño de comandante: siempre entra */
      var cmdName = P.cmd && P.cmd.name;
      out = can.filter(function(a){
        if (cmdName && a.name === cmdName && (P.cmdDmg || 0) >= 18) return true;
        return attackOk(a, blockers);
      });
    }
    out = keepHome(P, defP, out);
    /* provocada: debe atacar si puede, aunque el combate no le favorezca */
    var st = g();
    var turnNo = st && st.turnNo;
    can.forEach(function(a){
      if (a._goaded && (!a._goadedTurn || turnNo - a._goadedTurn <= 1) && out.indexOf(a) < 0) out.push(a);
    });
    /* idea 6: el estilo del rival decide con quién ataca */
    try {
      var rv = window.RIVAL;
      if (rv && typeof rv.attackChoice === 'function') {
        var pc = rv.attackChoice(P, out, blockers, can);
        if (Array.isArray(pc) && pc.length) out = pc;
      }
    } catch (e){}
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
    /* tierra: primero la de la mano; si no hay, una de la zona de mando */
    if (typeof aiPlayLand === 'function'){
      if (aiPlayLand(P)){ renderBoard(); await wait(700); }
    } else {
      var li = typeof aiBestLand === 'function' ? aiBestLand(P) : -1;
      if (li >= 0){ playFromHand(P, li, false); renderBoard(); await wait(700); }
    }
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
    /* en este formato dos básicas empiezan en la zona de mando: cuentan como tierras de la mano */
    var total = lands + (P.cmdLands ? P.cmdLands.length : 2);
    var s = 0;
    if (total >= 3 && total <= 5) s += 40;
    else if (total === 2) s += 22;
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
            /* el heraldo primero si se puede lanzar: es la mejor jugada del turno */
            if (diff !== 'easy' && P.cmd && !P.bf.some(function(x){ return x._cmd; })){
              var cc0 = cardOfSafe(P.cmd.name);
              if (cc0 && canPay(P, costOf(cc0), P.cmdCount * 2) && playFromHand(P, -1, true)){
                casts++;
                if (typeof renderBoard === 'function') renderBoard();
                await wait(700);
              }
            }
            for (var k = 0; k < (max || 8); k++){
              var opts = (P.hand || []).map(function(n, i){ return { n: n, i: i, c: cardOfSafe(n) }; })
                .filter(function(x){ return x.c && !x.c.land && canPay(P, costOf(x.c), 0); });
              if (!opts.length) break;
              var pick = null;
              if (diff === 'easy'){
                if (Math.random() < 0.4) break;
                pick = opts[Math.floor(Math.random() * opts.length)];
              } else {
                /* el removal se guarda para una amenaza real (difícil: tamaño 3; normal: tamaño 2);
                   las criaturas con texto de daño al entrar se lanzan siempre */
                var minThreat = diff === 'hard' ? 3 : 2;
                var big = foe.bf.some(function(x){ return isCrea(x) && pow(x) >= minThreat; });
                if (!big && num(foe.life) > 5){
                  var keep = opts.filter(function(o){
                    return /creature/.test(o.c.type || '') || !REMOVAL.test(oracleOf(o.c));
                  });
                  if (!keep.length) break;
                  opts = keep;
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
                  s += Math.min(5, c.cmc || 0);            /* gastar maná: a igualdad, la más cara */
                  /* idea 6: el rival con personalidad tiene sus preferencias */
                  try { var rv = window.RIVAL; if (rv && typeof rv.castScore === 'function') s += rv.castScore(P, c) || 0; } catch (e){}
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
            if (P.cmd && !P.bf.some(function(x){ return x._cmd; }) &&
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
          var handLands = function(){ return P.hand.filter(function(n){ return (cardOfSafe(n) || {}).land; }).length; };
          /* la mano del formato es de 5 cartas (las dos básicas ya están en la zona de mando) */
          while ((easy ? handLands() > 4 : handScore(P) < 40) && k < 3){
            k++;
            P.lib = shuffle(P.lib.concat(P.hand.splice(0)));
            draw(P, 5);
          }
          var free = (typeof FC !== 'undefined' && FC && FC.freeMulligan);
          var nb = free ? Math.max(0, k - 1) : Math.max(0, k);
          for (var i = 0; i < nb; i++){
            var hand = P.hand;
            var lands = hand.filter(function(n){ return (cardOfSafe(n) || {}).land; });
            var worst;
            if (lands.length > 3) worst = lands[0];
            else worst = hand.slice().sort(function(a, b){ return ((cardOfSafe(b) || {}).cmc || 0) - ((cardOfSafe(a) || {}).cmc || 0); })[0];
            var at = hand.indexOf(worst);
            if (at < 0) break;
            P.lib.push(hand.splice(at, 1)[0]);
          }
          P.mulligans = k;
          if (typeof logLine === 'function' && k) logLine(t('game.mulliganLog', { p: P.name, n: k }), 'sys');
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

    /* 10 · calidad de mano (5 cartas + 2 básicas en la zona de mando): muchas tierras puntúa menos */
    var good = { hand: ['Forest', 'Llanowar Elves', 'Opt', 'Divination', 'Hill Giant'], bf: [] };
    var bad = { hand: ['Forest', 'Island', 'Forest', 'Island', 'Hill Giant'], bf: [] };
    add('mano equilibrada puntúa más que una llena de tierras', handScore(good) > handScore(bad), handScore(good) + ' vs ' + handScore(bad));

    /* 11 · supervivencia: tres atacantes que juntos matan → se bloquea aunque se pierda la criatura */
    var atk11 = [mkPerm(930, 'A 3/3', 3, 3), mkPerm(931, 'B 3/3', 3, 3), mkPerm(932, 'C 3/3', 3, 3)];
    var def11 = { life: 8, bf: [mkPerm(933, 'Escudo 1/1', 1, 1), mkPerm(934, 'Escudo 1/1 b', 1, 1)] };
    var b11 = planBlocks(atk11, def11, 'normal');
    add('con 8 de vida ante 9 de daño se bloquea lo necesario', Object.keys(b11).length >= 1, JSON.stringify(b11));

    /* 12 · con vida de sobra no se regala un 3/3 contra un 5/5 */
    var a12 = mkPerm(935, 'Grande 5/5', 5, 5);
    var d12 = { life: 20, bf: [mkPerm(936, 'Mediano 3/3', 3, 3)] };
    add('con 20 de vida no se sacrifica un 3/3 contra un 5/5', !planBlocks([a12], d12, 'normal')[a12.id], 'ok');

    /* 13 · ataque: un 1/1 no entra contra un 2/2 (muere sin compensar) */
    var P13 = { life: 20, bf: [mkPerm(937, 'Frágil 1/1', 1, 1)], cmd: null };
    var def13 = { life: 20, bf: [mkPerm(938, 'Muro 2/2', 2, 2)] };
    add('un 1/1 no ataca a un 2/2', planAttackers(P13, def13).length === 0, planAttackers(P13, def13).length);

    /* 14 · golpe final: si pasa daño letal, ataca con todo */
    var P14 = { life: 20, bf: [mkPerm(939, 'Volador 4/4', 4, 4, ['flying']), mkPerm(940, 'Volador 3/3', 3, 3, ['flying'])], cmd: null };
    var def14 = { life: 6, bf: [mkPerm(941, 'Muro 9/9', 9, 9)] };
    add('con daño letal evasivo ataca con todo', planAttackers(P14, def14).length === 2, planAttackers(P14, def14).length);

    /* 15 · contraataque: con poca vida y un rival grande, se queda en casa quien pueda frenarlo */
    var P15 = { life: 6, bf: [mkPerm(942, 'Pequeño 2/2', 2, 2), mkPerm(943, 'Defensor 2/2', 2, 2)], cmd: null };
    var def15 = { life: 20, bf: [mkPerm(944, 'Bestia 6/6', 6, 6), mkPerm(945, 'Bestia 6/6 b', 6, 6)] };
    add('con 6 de vida no se ataca con todo', planAttackers(P15, def15).length < 2, planAttackers(P15, def15).length);

    /* 16 · el cambio parejo se acepta: mi 2/2 puede chocar con su 2/2 */
    var P16 = { life: 20, bf: [mkPerm(946, 'Mío 2/2', 2, 2)], cmd: null };
    var def16 = { life: 20, bf: [mkPerm(947, 'Suyo 2/2', 2, 2)] };
    add('un cambio parejo 2/2 por 2/2 sí se hace', planAttackers(P16, def16).length === 1, planAttackers(P16, def16).length);

    return out;
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(whenReady, 100);
  else document.addEventListener('DOMContentLoaded', function(){ setTimeout(whenReady, 100); });
  window.__aiUpgrade = { active: true, version: '20261129h' };
})();
