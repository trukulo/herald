/* ===== Mejoras de la IA (el tablero único) =====
   Capa compartida: no toca el motor, solo envuelve (o sustituye) funciones globales.

   1. Red de seguridad: el turno de la IA (y el piloto automático) ya no puede
      quedarse colgado. Si la promesa del turno rechaza, se anota y el turno se
      cierra; si pasan 30 s sin avanzar, el vigilante lo cierra igualmente.
   2. Dificultad real: fácil lanza al azar y deja maná sin usar, normal juega con
      la puntuación de texto, difícil aprovecha el maná y no malgasta el removal.
   5. Combate con cuentas: bloqueos dobles, iniciativa, toque mortal, arrollar y
      daño de comandante, con una única implementación de atacar/bloquear.
   9. Piloto automático completo: usa las habilidades activadas (y la lealtad de sus planeswalkers) igual
      que la IA, elige los atacantes con el mismo criterio y apunta a planeswalkers rivales.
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

  /* Personalidad según los colores del mazo: rojo/negro agresivo,
     azul/blanco defensivo, verde equilibrado. Devuelve un número:
     positivo = agresivo, negativo = defensivo. */
  function colorAggression(P){
    if (!P) return 0;
    if (typeof P._aiAggr === 'number') return P._aiAggr;
    var counts = { W:0, U:0, B:0, R:0, G:0 };
    var pool = [].concat(P.lib || [], P.hand || [], (P.bf || []).map(function(x){ return x && x.card && x.card.name; }).filter(Boolean));
    pool.forEach(function(n){
      var c = (typeof n === 'string') ? cardOfSafe(n) : n;
      if (!c) return;
      var cols = Array.isArray(c.ci) ? c.ci : (Array.isArray(c.colors) ? c.colors : []);
      cols.forEach(function(k){ if (counts[k] != null) counts[k]++; });
    });
    var score = counts.R * 2 + counts.B * 1.5 + counts.G * 0.5 - counts.U * 1.5 - counts.W * 1.0;
    P._aiAggr = score;
    return score;
  }
  function isAggressive(P){ return colorAggression(P) >= 4; }
  function isDefensive(P){ return colorAggression(P) <= -4; }
  /* Personalidad: agresivo, defensivo, equilibrado o caótico (improvisación) */
  function aiPersonality(P){
    var aggr = colorAggression(P);
    if (aggr >= 6) return 'aggressive';
    if (aggr <= -6) return 'defensive';
    if (Math.random() < 0.15) return 'chaotic';   /* 15% de las partidas: improvisación */
    return 'balanced';
  }
  function isChaotic(P){ return aiPersonality(P) === 'chaotic'; }

  /* ---------- amenaza: evalúa la mesa rival ---------- */
  function threatScore(P){
    /* devuelve un número: positivo = el rival es peligroso */
    var s = g(); if (!s || !P) return 0;
    var foe = (P === s.you) ? s.ai : s.you;
    if (!foe) return 0;
    var score = 0;
    /* criaturas del rival */
    (foe.bf || []).forEach(function(x){
      if (!isCrea(x)) return;
      score += pow(x) + tou(x);
      if (hid(x, 'flying')) score += 2;
      if (hid(x, 'trample')) score += 1;
      if (hid(x, 'deathtouch')) score += 2;
      if (x._cmd) score += 5;  /* comandante */
    });
    /* vida del rival (más vida = más tiempo para nosotros) */
    score -= Math.max(0, (foe.life || 20) - 10) * 0.5;
    /* nuestra vida baja = más amenaza */
    if ((P.life || 20) <= 10) score += 5;
    if ((P.life || 20) <= 5) score += 10;
    /* comandante rival a punto de matar */
    if (foe.cmdDmg && foe.cmdDmg >= 18) score += 8;
    return score;
  }
  function isWinning(P){ return threatScore(P) < 5; }
  function isLosing(P){ return threatScore(P) >= 15; }
  function isDesperate(P){ return (P.life || 20) <= 5; }

  function diffFor(P){
    var s = g();
    if (!s) return 'normal';
    if (s.ai === P) return s.diff || 'normal';
    /* el piloto automático del jugador usa la dificultad elegida */
    if (s.you === P && (s.auto || (typeof window !== 'undefined' && window.__simFast))) return s.diff || 'normal';
    return 'normal';
  }
  /* protección (CR 702.16): una criatura protegida no bloquea ni es bloqueada por la calidad nombrada */
  function protectsBlock(a, b){
    try {
      if (window.combatProtects) return !!(window.combatProtects(a.card, b.card) || window.combatProtects(b.card, a.card));
      var R = window.RULES;
      if (R && typeof R.protectedFrom === 'function') return !!(R.protectedFrom(a, b.card) || R.protectedFrom(b, a.card));
    } catch (e){}
    return false;
  }
  /* v23 · gasto de maná de la IA: en vez de lanzar siempre la carta mejor puntuada y ver qué queda, se busca el
     conjunto de hasta 4 cartas (entre las 7 mejor puntuadas) que se puede pagar a la vez gastando MÁS maná, y
     solo se lanzan esas. Cálculo puro sobre las fuentes sin girar: no toca el campo ni paga nada. */
  function manaSupply(P){
    var out = [];
    (P.bf || []).forEach(function(x){
      if (x.tapped || (isCrea(x) && x.summoning)) return;
      try { (manaUnits(x) || []).forEach(function(un){ out.push(un); }); } catch (e){}
    });
    return out;
  }
  function payable(units, costs){
    var pool = units.slice(), gen = 0, needs = [];
    costs.forEach(function(k){
      gen += k.generic || 0;
      Object.keys(k.colors || {}).forEach(function(col){ for (var i = 0; i < k.colors[col]; i++) needs.push(col); });
    });
    for (var i = 0; i < needs.length; i++){
      var bi = -1, bl = 99;
      for (var j = 0; j < pool.length; j++){
        if (pool[j].indexOf(needs[i]) >= 0 && pool[j].length < bl){ bl = pool[j].length; bi = j; }
      }
      if (bi < 0) return false;
      pool.splice(bi, 1);
    }
    return pool.length >= gen;
  }
  /* opts va ordenado de mejor a peor puntuación; devuelve los índices de mano del conjunto elegido, o null */
  function planCasts(P, opts){
    try {
      if (!opts || opts.length < 2 || typeof manaUnits !== 'function' || typeof costOf !== 'function') return null;
      var units = manaSupply(P), cand = opts.slice(0, 7), n = cand.length;
      var best = null, bestScore = -1e9;
      for (var mask = 1; mask < (1 << n); mask++){
        var pick = [], k;
        for (k = 0; k < n; k++) if (mask & (1 << k)) pick.push(k);
        if (pick.length > 4) continue;
        var costs = pick.map(function(x){ return costOf(cand[x].c); });
        if (!payable(units, costs)) continue;
        var spent = 0, pos = 0;
        costs.forEach(function(k){
          spent += (k.generic || 0);
          Object.keys(k.colors || {}).forEach(function(col){ spent += k.colors[col]; });
        });
        pick.forEach(function(x){ pos += x; });
        var score = spent * 100 - pos;                 /* primero gastar más maná; a igualdad, las de mejor puntuación */
        if (score > bestScore){ bestScore = score; best = pick; }
      }
      return best ? best.map(function(x){ return cand[x].i; }) : null;
    } catch (e){ return null; }
  }
  /* Ritmo visual de la IA. Las decisiones (atacar, lanzar, bloquear) se calculan al instante;
     lo único que tarda son estas pausas, que solo existen para que se vea la jugada.
     Modos: x1 (lento: el doble de la x1 anterior de 4,8), x2, x4 y x8 (más rápido para ver las jugadas).
     La velocidad vale para la IA oponente y para el piloto. Se conservan normal/fast/instant por compatibilidad. */
  var SPEEDS = { normal: 1, fast: 0.6, instant: 0.15, x1: 9.6, x2: 4.8, x4: 2.4, x8: 1.2 };
  function animScale(){
    var m = (typeof window !== 'undefined' && window.__aiSpeed) || null;
    if (!m){
      try { m = window.localStorage && window.localStorage.getItem('herald_ai_speed'); } catch (e){ m = null; }
    }
    return SPEEDS[m] != null ? SPEEDS[m] : SPEEDS.fast;
  }
  window.__aiSetSpeed = function(mode){
    if (SPEEDS[mode] == null) return false;
    window.__aiSpeed = mode;
    try { window.localStorage && window.localStorage.setItem('herald_ai_speed', mode); } catch (e){}
    return true;
  };
  /* `floor`: mínimo en ms para pausas que dejan ver una animación (el ataque). */
  function wait(ms, floor){
    /* solo el banco de partidas juega sin esperas; el piloto automático pausa igual que la IA */
    if (typeof window !== 'undefined' && window.__simFast) return Promise.resolve();
    /* __aiPace ya incluye el modo de velocidad (se envuelve en whenReady); sin él, se escala aquí */
    var t1 = typeof window.__aiPace === 'function' ? window.__aiPace(ms) : Math.round(ms * animScale());
    /* el mínimo de una animación se escala igual que la pausa (x1 lo multiplica por 8) */
    var fl = floor ? Math.max(25, Math.round(floor * animScale() / SPEEDS.fast)) : 0;
    var t = Math.max(fl, t1);
    return new Promise(function(r){ setTimeout(r, t); });
  }

  /* ---------- 1 · red de seguridad ---------- */
  var GUARD = { limit: 20, since: 0, forced: 0, timer: 0 };

  function aiTurnOpen(){
    var s = g();
    return !!(s && s.you && !s.over && s.turn === 'ai' && !s.pending && !s._stackPaused && !document.getElementById('stackAsk'));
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
      /* en x1 el turno dura ~8 veces más: el límite crece en la misma proporción */
      var lim = GUARD.limit * Math.max(1, animScale() / SPEEDS.fast);
      if (now - GUARD.since < lim * 1000) return;
      GUARD.since = 0;
      GUARD.forced++;
      console.error('Turno de la IA bloqueado ' + lim + ' s: se cierra el turno');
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
      if (protectsBlock(a, b)) return false;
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
    if (window.G && window.G.noBlockFor === defP) return {};    var blocks = {};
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
      if ((dangerous || menace) && legal.length >= 2){
        for (var i = 0; i < legal.length; i++){
          for (var j = i + 1; j < legal.length; j++){
            var pair = [legal[i], legal[j]];
            var killed = fight(a, pair).attackerDied;
            if (!killed && !(menace && pow(a) >= life)) continue;   /* amenaza letal: se bloquea aunque no lo mate */
            var s2 = blockValue(a, pair, life);
            if (!best || s2 > best.s) best = { s: s2, bs: pair, dbl: true };
          }
        }
      }
      if (!best) return;

      var r = fight(a, best.bs);
      var losing = !r.attackerDied && r.killed.length > 0;   /* mi bloqueador muere y el atacante no */
      var lethal = pow(a) >= life || (hid(a, 'trample') && (pow(a) - (best.bs.reduce(function(s, b){ return s + tou(b); }, 0))) >= life);
      var threat = threatScore(defP);
      var worthThreshold = isAggressive(defP) ? 22 : (isDefensive(defP) ? 8 : 14);
      /* amenaza: si vamos perdiendo, bloquear más; si ganando, menos */
      if (threat >= 15) worthThreshold -= 6;
      if (threat < 5) worthThreshold += 4;
      var worth = best.dbl || lethal || (best.s >= worthThreshold && (!losing || lifeAfter <= 6));
      /* chump-block: si vamos perdiendo, sacrificar bloqueadores para sobrevivir */
      if (!worth && hard && life <= 5 && legal.length) worth = true;
      if (!worth && threat >= 15 && life <= 8 && legal.length) worth = true;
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
      var rPrev = fight(cand.a, cand.bs);
      var prevented = pow(cand.a) - (rPrev.toPlayer || 0);
      if (prevented < 0) prevented = 0;
      blocks[cand.a.id] = cand.bs.length > 1 ? cand.bs.map(function(b){ return b.id; }) : cand.bs[0].id;
      cand.bs.forEach(function(b){ taken[b.id] = true; });
      unblocked = unblocked.filter(function(x){ return x !== cand.a; });
      dmg -= prevented;
    }
    return blocks;
  }

  /* ---------- combate: riesgo y recompensa ----------
     Antes la IA solo atacaba si no perdía la criatura (salvo cambio muy favorable) y, además,
     el código leía un `P` que no existía dentro de attackOk: lanzaba ReferenceError y el ataque
     se abortaba. Ahora cada ataque se puntúa (lo que gano menos lo que pierdo) y se compara con
     una tolerancia al riesgo que sube con la ventaja de cartas, con la presión sobre la vida del
     rival y con el coste de no atacar, y baja con las criaturas importantes. */

  /* Recursos de un jugador: cartas en mano + criaturas en mesa. */
  function resourcesOf(P){
    var hand = (P && P.hand) ? P.hand.length : 0;
    var crea = ((P && P.bf) || []).filter(isCrea).length;
    return hand + crea;
  }

  /* Estilo de combate según la personalidad de colores: cuánto duele perder una criatura
     (keep) y cuánto riesgo se acepta de base (base). */
  function combatStyle(P){
    if (isAggressive(P)) return { keep: 0.7, base: 5 };
    if (isDefensive(P)) return { keep: 1.2, base: 1 };
    return { keep: 1.0, base: 2.5 };
  }

  /* Valor del daño al jugador: cada punto pesa más cuanto menos vida le queda. */
  function dmgValue(defP, n){
    if (n <= 0) return 0;
    var life = num(defP && defP.life) || 20;
    if (n >= life) return 100;                                  /* letal */
    var press = life < 20 ? 1 + (20 - life) / 12 : 1;           /* 1 con 20 de vida, 2,2 con 5 */
    return n * 1.2 * press;
  }

  /* Cuánta pérdida neta acepta la IA al atacar con `a` (número positivo). */
  function riskTolerance(P, defP, a){
    var st = combatStyle(P);
    var tol = st.base;
    /* ventaja de cartas: quien va por delante puede permitirse cambiar piezas */
    var adv = resourcesOf(P) - resourcesOf(defP);
    tol += Math.max(-3, Math.min(3, adv)) * 1.0;
    /* presión: cuanto más cerca de morir está el rival, más se arriesga */
    var dl = num(defP && defP.life) || 20;
    if (dl <= 12) tol += Math.min(4, (13 - dl) * 0.5);
    /* no atacar también cuesta: el rival gana tiempo, y las partidas se alargan */
    var st0 = g();
    tol += 1.0 + ((st0 && st0.turnNo >= 8) ? 1.0 : 0);
    /* conservación situacional: la estrella y el comandante se protegen más que el resto */
    var wa = worthOf(a);
    var mine = ((P && P.bf) || []).filter(isCrea);
    var avgW = mine.length ? mine.reduce(function(sum, x){ return sum + worthOf(x); }, 0) / mine.length : wa;
    if (wa >= 14 && wa >= avgW * 1.6) tol -= 2.5;
    if (P && P.cmd && a.name === P.cmd.name) tol -= 2;
    /* con poca vida propia no hay margen para regalar nada */
    if (P && typeof P.life === 'number' && P.life <= 6) tol -= 2;
    return Math.max(0, Math.min(tol, 6 + st.base));
  }

  /* Puntúa atacar con `a` contra lo que pueden poner delante. Positivo = compensa.
     Se prueba sin bloqueo, cada bloqueador legal por separado y el bloqueo doble de los dos
     más fuertes; el resultado mezcla el peor caso (el rival elige) con la media. */
  function evaluateCombat(P, defP, a, blockers){
    var st = combatStyle(P);
    var wa = worthOf(a);
    var lifelink = hid(a, 'lifelink');
    var legal = legalFor(a, blockers);
    function outcome(bs){
      if (!bs.length){
        var d = pow(a);
        return dmgValue(defP, d) + (lifelink ? d * 0.5 : 0);
      }
      var r = fight(a, bs);
      var sc = 0;
      r.killed.forEach(function(x){ sc += worthOf(x); });            /* lo que elimino */
      if (r.attackerDied) sc -= wa * st.keep;                        /* lo que pierdo */
      if (r.toPlayer > 0) sc += dmgValue(defP, r.toPlayer);          /* arrollar */
      if (lifelink) sc += pow(a) * 0.5;
      return sc;
    }
    if (!legal.length){
      var free = outcome([]);
      return { score: free, worst: free, mean: free, legal: 0 };
    }
    var opts = [[]];
    legal.forEach(function(b){ opts.push([b]); });
    if (legal.length >= 2){
      opts.push(legal.slice().sort(function(x, y){ return pow(y) - pow(x); }).slice(0, 2));
    }
    var vals = opts.map(outcome);
    var worst = Math.min.apply(null, vals);
    var mean = vals.reduce(function(sum, v){ return sum + v; }, 0) / vals.length;
    return { score: 0.65 * worst + 0.35 * mean, worst: worst, mean: mean, legal: legal.length };
  }

  /* ¿Merece la pena atacar con `a` sabiendo lo que pueden poner delante? */
  function attackOk(P, a, blockers, defP){
    if (!legalFor(a, blockers).length) return true;            /* nadie puede bloquearlo */
    var ev = evaluateCombat(P, defP || {}, a, blockers);
    return ev.score >= -riskTolerance(P, defP || {}, a);
  }

  /* Contraataque: si lo que tiene el rival me mataría aunque bloquee con lo que se queda en casa,
     se dejan en casa los atacantes más flojos hasta estar a salvo. */
  function keepHome(P, defP, out){
    if (typeof P.life !== 'number') return out;
    if (isAggressive(P)) return out;   /* agresivo: no se queda en casa */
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
    var threshold = isDefensive(P) ? myLife + 4 : myLife;
    while (chosen.length && exposed() >= threshold) chosen.pop();               /* el más flojo se queda */
    return chosen;
  }

  /* Un único criterio de ataque para la IA y para el piloto automático. */
  function planAttackers(P, defP){
    if (window.G && window.G.cantAttackFor === P) return [];    var can = (P.bf || []).filter(function(x){ return awake(x) && !x.summoning && !hid(x, 'defender'); });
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
        return attackOk(P, a, blockers, defP);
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
    if (!abilityHook) grabAbilityHook();
    if (abilityHook) { try { abilityHook(P); } catch (e){} }
  }

  /* ---------- lo que se perdía al sustituir aiCast / aiAttack / aiBlocks ----------
     Este módulo SUSTITUYE esas funciones ~100 ms después de cargar la página, y con ello se caían los
     envoltorios que otras capas les habían puesto (herald_rules_fix.js ya lo avisaba para aiBlocks).
     Aquí se vuelven a llamar de forma explícita, cada uno solo si existe. */
  function preCast(P){
    var s = g();
    if (s && s.noSpellsFor === P) return false;                 /* «los jugadores no pueden lanzar hechizos» */
    try {
      if (s) {
        var A = window.ACTIVATE, PR = window.PROTO;
        /* las capas deciden si P es la IA o el piloto automático (antes solo el rival) */
        if (A && A.aiUnearth) A.aiUnearth(P);                   /* rules_activate: resurgir y canalizar */
        if (A && A.aiChannel) A.aiChannel(P);
        if (PR && PR.aiReconfigure) PR.aiReconfigure(P);        /* rules_proto: reconfigurar */
      }
    } catch (e){}
    return true;
  }
  function postCast(P){
    var s = g(), x = window.__aiExtra || {};
    try { if (window.EVERGREEN && window.EVERGREEN.aiEquip) window.EVERGREEN.aiEquip(P); } catch (e){}   /* equipar */
    try { if (x.levelUp) x.levelUp(P); } catch (e){}                                                     /* subir de nivel */
    try { if (x.impulse && s && P === s.ai) x.impulse(P); } catch (e){}                                  /* impulso (destierro) */
    useAbilities(P);                                            /* habilidades activadas y lealtad (también el piloto) */
  }

  /* Planeswalkers rivales: si el daño de los atacantes los mata, o por azar, se les ataca a ellos.
     Si el daño ya es letal para el jugador, se va a la cara. */
  function pickPwTarget(P, defP, chosen){
    var s = g(); if (!s) return;
    s.pwTarget = null;
    var pws = ((defP && defP.bf) || []).filter(function(x){
      return x && x.card && /planeswalker/i.test(String(x.card.type || '')) && num(x.loyalty) > 0;
    });
    if (!pws.length || !chosen || !chosen.length) return;
    var power = sumPow(chosen);
    if (power >= num(defP.life)) return;
    var best = pws.slice().sort(function(a, b){ return num(a.loyalty) - num(b.loyalty); })[0];
    if (power >= num(best.loyalty) || Math.random() < 0.55) s.pwTarget = best.id;
  }

  /* Bloqueos ilegales fuera: evasión, amenaza, «no puede bloquear», paso de tierra, miedo… */
  function legalBlocks(attackers, defP, atkP, blocks){
    try {
      var out = blocks || {};
      var E = window.EVERGREEN, R = window.RULES;
      if (E && E.sanitizeBlocks) out = E.sanitizeBlocks(atkP, defP, attackers, out);
      Object.keys(out).forEach(function(id){
        var a = ((atkP && atkP.bf) || []).find(function(x){ return x.id === +id; });
        var ids = [].concat(out[id]);
        var ok = ids.filter(function(bid){
          var b = ((defP && defP.bf) || []).find(function(x){ return x.id === bid; });
          if (a && b && protectsBlock(a, b)) return false;
          return !a || !b || !R || !R.canItBlock || R.canItBlock(a, b);
        });
        if (a && hid(a, 'menace') && ok.length < 2) ok = [];
        if (ok.length === ids.length) return;
        if (!ok.length) delete out[id]; else out[id] = ok.length > 1 ? ok : ok[0];
      });
      return out;
    } catch (e){ return blocks; }
  }

  /* ---------- turnos del piloto (punto 9) ---------- */
  async function playYouTurn(){
    var s = g();
    if (!s || s.over || s.turn !== 'you' || s.phase !== 'main1') return;
    var P = s.you;
    s.selected.clear();
    /* tierra: primero la de la mano; si no, una de la zona de mando */
    /* pausas también con el piloto encendido: solo el banco (__simFast) va sin esperas */
    var FAST = !!window.__simFast;
    if (typeof aiPlayLand === 'function'){
      if (aiPlayLand(P)){ renderBoard(); if(!FAST) await wait(700); }
    } else {
      var li = typeof aiBestLand === 'function' ? aiBestLand(P) : -1;
      if (li >= 0){ playFromHand(P, li, false); renderBoard(); if(!FAST) await wait(700); }
    }
    await aiCast(P, 8);                       /* aiCast ya termina usando habilidades */
    if(!FAST) await wait(400);
    if (s.over) return;
    beginCombat();
    try { if (window.__aiExtra && window.__aiExtra.combatBegin) window.__aiExtra.combatBegin(P); } catch (e){}
    var chosen = planAttackers(P, s.ai);
    pickPwTarget(P, s.ai, chosen);
    chosen.forEach(function(c){ s.selected.add(c.id); });
    renderBoard();
    if(!FAST) await wait(300);
    if (s.over) return;
    if (s.selected.size) await attackStep(); else { s.phase = 'main2'; renderPhase(); }
    if (s.over) return;
    await aiCast(P, 4);                       /* segunda fase principal: gastar lo que sobre */
    if(!FAST) await wait(350);
    endTurn();
  }

  /* ---------- IA: turno de ataque (punto 5) ---------- */
  async function aiAttackTurn(P, defP){
    var s = g();
    try { if (window.__aiExtra && window.__aiExtra.combatBegin) window.__aiExtra.combatBegin(P); } catch (e){}
    var chosen = planAttackers(P, defP);
    if (!chosen.length) return false;
    try { if (window.NINJUTSU && typeof window.NINJUTSU.aiAttack === 'function') window.NINJUTSU.aiAttack(P, chosen); } catch (e) {}
    pickPwTarget(P, defP, chosen);
    logLine(t('game.attackAI', { p: P.name, l: chosen.map(function(a){ return cardName(a.card); }).join(', ') }), P === s.you ? 'you' : 'ai');
    chosen.forEach(function(a){ applyTrigger(P, a, 'attack'); });
    if (defP === s.you && !s.auto && (s.you.bf || []).some(awake)){
      startBlocks(chosen);
      return true;
    }
    var blocks = defP === s.you ? aiBlocks(chosen, s.you, P) : {};
    /* truco de combate: subir un atacante si cambia el resultado */
    try { if (window.AI_INSTANT && typeof window.AI_INSTANT.pumpCombat === 'function') window.AI_INSTANT.pumpCombat(P, defP, chosen, blocks); } catch (e){}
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
    await wait(460, 200);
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
    /* el modo de velocidad también manda sobre las pausas del turno de la IA que viven en index.html (`sleep`) */
    try {
      if (typeof window.__aiPace === 'function' && !window.__aiPace.__speed){
        var basePace = window.__aiPace;
        window.__aiPace = function(ms){ return basePace(Math.round(ms * animScale())); };
        window.__aiPace.__speed = true;
      }
    } catch (e){}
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
          var failed = {}, fails = 0;           /* cartas que no se pudieron lanzar (sin objetivo, etc.) */
          if (!preCast(P)) return 0;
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
              /* improvisación: solo en fácil o en una partida «caótica»; en normal y difícil no se
                 termina el turno guardando maná al azar */
              if (casts > 0 && (diff === 'easy' || isChaotic(P)) && Math.random() < (diff === 'easy' ? 0.25 : 0.12)) break;
              var _baseOpts = (P.hand || []).map(function(n, i){ return { n: n, i: i, c: cardOfSafe(n), adv: false }; })
                .filter(function(x){ return x.c && !x.c.land && !failed[x.n] && canPay(P, costOf(x.c), 0); });
              var _advOpts = (P.hand || []).map(function(n, i){ return { n: n, i: i, c: cardOfSafe(n), adv: true }; })
                .filter(function(x){ return x.c && !x.c.land && isAdventureCard(x.c) && !failed[x.n] && canPay(P, costOf(x.c), 0); });
              var opts = _baseOpts.concat(_advOpts);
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
                var threat = threatScore(P);
                var rank = function(c){
                  var o = oracleOf(c);
                  var s = 0;
                  if (REMOVAL.test(o) && foe.bf.some(isCrea)) s += 38;
                  if (/search your library|draw|scry|surveil/.test(o)) s += 16;
                  if (/creature/.test(c.type || '')) s += 18 + pow({ card: c, pow: c.pow || 0, a: 0, b: 0, tou: c.tou || 0 });
                  if (/ramp|add \{|treasure|search .*basic land/.test(o)) s += 22;
                  if (/\+1\/\+1 counter|gets \+/.test(o)) s += 12;
                  if (/kicker/i.test(o)) s += 8;
                  if (/choose one|choose one or both/i.test(o)) s += 6;
                  if (/energy/i.test(o)) s += 5;
                  if (/board wipe|destroy all|each creature/.test(o)) s += 10;
                  s -= Math.max(0, (c.cmc || 0) - 4) * 2;
                  s += Math.min(5, c.cmc || 0);            /* gastar maná: a igualdad, la más cara */
                  /* amenaza: si vamos perdiendo, priorizar removal y bloqueadores */
                  if (threat >= 15){
                    if (REMOVAL.test(o)) s += 15;
                    if (/creature/.test(c.type || '') && (c.tou || 0) >= 3) s += 8;
                    if (/board wipe|destroy all|each creature/.test(o)) s += 12;
                  }
                  /* si vamos ganando, priorizar agresión */
                  if (threat < 5){
                    if (/creature/.test(c.type || '')) s += 5;
                    if (/damage|burn|lightning/.test(o)) s += 6;
                  }
                  /* idea 6: el rival con personalidad tiene sus preferencias */
                  try { var rv = window.RIVAL; if (rv && typeof rv.castScore === 'function') s += rv.castScore(P, c) || 0; } catch (e){}
                  return s;
                };
                opts.sort(function(a, b){
                  var d = (rank(b.c) + (b.adv ? 20 : 0)) - (rank(a.c) + (a.adv ? 20 : 0));
                  if (!d && diff === 'hard') return costG(b.c) - costG(a.c);
                  return d;
                });
                var planIdx = planCasts(P, opts);
                if (planIdx && planIdx.length){
                  var planned = opts.filter(function(o){ return planIdx.indexOf(o.i) >= 0; });
                  if (planned.length) opts = planned;
                }
                /* caos: a veces elige una de las 3 mejores, no siempre la mejor */
                if (opts.length > 1 && Math.random() < (diff === 'easy' ? 0.6 : diff === 'hard' ? 0.15 : 0.35)){
                  pick = opts[Math.floor(Math.random() * Math.min(3, opts.length))];
                } else {
                  pick = opts[0];
                }
              }
              if (pick.adv) P._asAdventure = true;
              var _pfhRes = playFromHand(P, pick.i, false);
              if (pick.adv) P._asAdventure = false;
              if (!_pfhRes){
                /* antes un solo fallo cortaba el bucle y se acababa el turno con maná y cartas jugables */
                failed[pick.n] = true;
                if (++fails > 5) break;
                k--;
                continue;
              }
              casts++;
              if (typeof renderBoard === 'function') renderBoard();
              await wait(diff === 'easy' ? 900 : 700);
            }
            if (P.cmd && !P.bf.some(function(x){ return x._cmd; }) &&
                canPay(P, costOf(cardOfSafe(P.cmd.name)), P.cmdCount * 2)){
              if (playFromHand(P, -1, true)){ casts++; await wait(700); }
            }
          } catch (e){ console.error('aiCast: no se pudo lanzar una carta', e); }
          /* activar habilidades de lealtad de planeswalkers */
          try {
            var _pwList = (P.bf || []).filter(function(x){ return x && x.card && /planeswalker/i.test(String(x.card.type||'')) && x.loyalty != null && x._pwActivatedTurn !== (G.turnNo||0); });
            _pwList.forEach(function(pw){
              if (pw._pwActivatedTurn === (G.turnNo||0)) return;
              var txt = String(pw.card.oracle || pw.card.en || '');
              var abs = [];
              var re = /([+\-]\d+):\s*([^+\-\n]+)/g, m;
              while ((m = re.exec(txt))) abs.push({ cost: parseInt(m[1],10), effect: m[2].trim() });
              if (!abs.length) return;
              // pick: prefer +1 if affordable, else lowest-cost affordable
              var affordable = abs.filter(function(a){ return (pw.loyalty + a.cost) >= 0; });
              if (!affordable.length) return;
              var pick = affordable.find(function(a){ return a.cost >= 0; }) || affordable.sort(function(a,b){ return a.cost - b.cost; })[0];
              if (!pick) return;
              pw.loyalty += pick.cost;
              pw._pwActivatedTurn = (G.turnNo||0);
              try { applySpell(P, Object.assign({}, pw.card, { oracle: pick.effect }), pw.card.name); } catch (e) {}
              try { checkDeaths(); } catch (e) {}
              casts++;
            });
          } catch (e) {}
          postCast(P);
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
          var blocks = planBlocks(attackers, defP, diff);
          return legalBlocks(attackers, defP, atkP, blocks);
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

    /* 17 · attackOk recibe al jugador: ya no lanza ReferenceError */
    var P17 = { life: 20, hand: [], bf: [mkPerm(950, 'Mío 3/3', 3, 3)], cmd: null };
    var def17 = { life: 20, hand: [], bf: [mkPerm(951, 'Suyo 2/2', 2, 2)] };
    var ok17 = true; try { attackOk(P17, P17.bf[0], def17.bf, def17); } catch (e){ ok17 = false; }
    add('attackOk(P, ...) no lanza excepción', ok17, ok17);
    add('un 3/3 ataca a un 2/2 (gana el combate)', attackOk(P17, P17.bf[0], def17.bf, def17) === true, 'ok');

    /* 18 · con ventaja de cartas y el rival a poca vida se acepta un cambio que antes se rechazaba:
       un 3/3 contra un 3/3 del rival ya era cambio parejo; aquí el rival es un 4/4 de más coste
       y solo compensa si hay presión y ventaja */
    var mine18 = mkPerm(952, 'Mío 3/3', 3, 3);
    var wall18 = mkPerm(953, 'Suyo 4/4', 4, 4); wall18.card.cmc = 4;
    var calm = { life: 20, hand: [1, 2], bf: [mine18] }, foeCalm = { life: 20, hand: [1, 2], bf: [wall18] };
    add('sin ventaja ni presión, un 3/3 no ataca a un 4/4', attackOk(calm, mine18, foeCalm.bf, foeCalm) === false, 'ok');
    var push = { life: 20, hand: [1, 2, 3, 4, 5], bf: [mine18, mkPerm(954, 'Extra 2/2', 2, 2), mkPerm(955, 'Extra 2/2b', 2, 2)] };
    var foeLow = { life: 4, hand: [], bf: [wall18] };
    add('con ventaja de cartas y el rival a 4 de vida, el 3/3 sí presiona', attackOk(push, mine18, foeLow.bf, foeLow) === true,
      JSON.stringify(evaluateCombat(push, foeLow, mine18, foeLow.bf)));

    /* 19 · evaluateCombat: el peor caso de atacar a un muro es perder la criatura */
    var evw = evaluateCombat(calm, foeCalm, mine18, foeCalm.bf);
    add('evaluateCombat marca negativo el ataque contra un muro mayor', evw.score < 0 && evw.worst < 0, JSON.stringify(evw));

    /* 20 · la velocidad de animación se puede cambiar y se valida */
    add('__aiSetSpeed rechaza modos desconocidos', window.__aiSetSpeed('turbo') === false, 'ok');

    return out;
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(whenReady, 100);
  else document.addEventListener('DOMContentLoaded', function(){ setTimeout(whenReady, 100); });
  window.__aiUpgrade = { active: true, version: '20261222f', evaluateCombat: evaluateCombat, attackOk: attackOk, riskTolerance: riskTolerance, legalBlocks: legalBlocks, pickPwTarget: pickPwTarget, install: whenReady };
})();
