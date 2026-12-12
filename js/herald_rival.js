/* ============================================================
   Rival con personalidad (idea 6)
   La IA deja de ser anónima: cada partida la juega un rival con
   nombre, estilo de juego y comentarios propios.

   · Cuatro rivales: agresiva, defensiva, tramposa y codiciosa.
     El estilo cambia lo que la IA prioriza al lanzar (js/ai_upgrade.js)
     y con quién ataca. No cambia reglas, vidas ni costes.
   · Comentarios en el registro y en el aviso: al empezar, al atacar,
     al lanzar, al matar, al recibir daño y al ganar o perder.
   · Todo va enganchado por encima del motor. Si este archivo no se
     carga, el juego sigue igual y la IA no habla.
   ============================================================ */
(function () {
  'use strict';

  var VERSION = '20261211b';
  var KEY_LAST = 'herald_rival_last';
  var COOLDOWN = 9000;   /* ms entre comentarios (los de inicio y final no cuentan) */

  var LG = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2);
  if (['es', 'en', 'fr'].indexOf(LG) < 0) LG = 'es';

  /* ---------- textos ---------- */
  var TX = {
    es: {
      bravo: {
        name: 'Reyna la Temeraria', style: 'rival agresiva · ataca con todo',
        lines: {
          start: ['¡Al ataque! Nada de esperar.', 'La mesa es mía. Sígueme si puedes.'],
          taunt: ['¿Vas a jugar o vas a mirar?', 'El turno se hace largo, ¿eh?'],
          cast: ['¡Esto se acaba rápido!', 'Más presión. Siempre más.'],
          hit: ['¡Buena esa! Pero no basta.', 'Un rasguño. Nada más.'],
          bigHit: ['¡Auch! Eso sí ha dolido.', 'Me has tocado la armadura.'],
          kill: ['Uno menos.', 'La prisa cobra su precio.'],
          lost: ['No importa. Tengo más.', 'Ese no era el plan.'],
          win: ['Te lo dije: la prisa gana.', '¿Ves? Había que atacar.'],
          lose: ['Bien jugado… esta vez.', 'Me he pasado de frenada.']
        }
      },
      muro: {
        name: 'Maestro Oren', style: 'rival defensiva · espera su momento',
        lines: {
          start: ['Primero la defensa. Luego el golpe.', 'Todo a su tiempo, joven heraldo.'],
          taunt: ['Paciencia. Todo llega.', 'Aún no es el momento.'],
          cast: ['Como estaba previsto.', 'La preparación gana partidas.'],
          hit: ['Ese daño lo anoto.', 'Calculado. Casi.'],
          bigHit: ['Demasiado para mi cuenta.', 'Debo replantear la defensa.'],
          kill: ['Exactamente como lo planeé.', 'Ese era el error que esperaba.'],
          lost: ['Una pieza menos. Aún hay plan.', 'Costoso, pero aceptable.'],
          win: ['La paciencia siempre cobra.', 'Como una partida de ajedrez.'],
          lose: ['Me faltó una respuesta.', 'Buen pulso. Aprenderé.']
        }
      },
      trampa: {
        name: 'Nix, la Sombra', style: 'rival tramposa · guarda maná y sorpresas',
        lines: {
          start: ['No sabes lo que tengo en la mano.', 'Juega tranquilo. Yo lo haré mejor.'],
          taunt: ['¿Seguro que esa es tu mejor jugada?', 'Tengo algo para eso.'],
          cast: ['Sorpresa.', 'Justo lo que necesitaba.'],
          hit: ['Interesante…', 'Anotado. Y devuelto.'],
          bigHit: ['No lo vi venir. Mentira: sí.', 'Ese golpe casi me descubre.'],
          kill: ['Caíste en la trampa.', 'Nunca viste el golpe final.'],
          lost: ['Un cebo menos.', 'Otra pieza fuera del tablero.'],
          win: ['Nunca viste el golpe final.', 'El farol era mío.'],
          lose: ['Buen farol.', 'Me leíste bien.']
        }
      },
      codicioso: {
        name: 'Tamsin la Acaparadora', style: 'rival codiciosa · busca cartas y cartas grandes',
        lines: {
          start: ['Cuanto más grande, mejor.', 'Yo colecciono victorias.'],
          taunt: ['Esto vale oro, ¿sabes?', 'Ya casi tengo lo que quiero.'],
          cast: ['¡A la colección!', 'Cada carta cuenta.'],
          hit: ['Eso me ha costado.', 'No toques mi tesoro.'],
          bigHit: ['¡Mi tesoro!', 'Esto sale caro.'],
          kill: ['A la caja con los demás.', 'Una pieza para mi vitrina.'],
          lost: ['Qué desperdicio.', 'Me quedo con la lección.'],
          win: ['Todo es mío.', 'Como debe ser.'],
          lose: ['Me quedo con la lección.', 'La próxima me la quedo toda.']
        }
      }
    },
    en: {
      bravo: {
        name: 'Reyna the Bold', style: 'aggressive rival · attacks with everything',
        lines: {
          start: ['Attack! No waiting.', 'The table is mine. Keep up.'],
          taunt: ['Are you playing or just watching?', 'Long turn, is it not?'],
          cast: ['This ends fast!', 'More pressure. Always more.'],
          hit: ['Good one! Not enough.', 'A scratch. Nothing more.'],
          bigHit: ['Ouch! That hurt.', 'You dented the armour.'],
          kill: ['One less.', 'Speed has a price.'],
          lost: ['No matter. I have more.', 'That was not the plan.'],
          win: ['I told you: speed wins.', 'See? Attack, always.'],
          lose: ['Well played… this time.', 'I went too fast.']
        }
      },
      muro: {
        name: 'Master Oren', style: 'defensive rival · waits for the right moment',
        lines: {
          start: ['Defence first. Then the blow.', 'All in good time, young herald.'],
          taunt: ['Patience. Everything comes.', 'Not yet.'],
          cast: ['As planned.', 'Preparation wins games.'],
          hit: ['I note that damage.', 'Calculated. Almost.'],
          bigHit: ['Too much for my count.', 'I must rethink the defence.'],
          kill: ['Exactly as planned.', 'That was the mistake I expected.'],
          lost: ['One piece less. Still a plan.', 'Costly, but acceptable.'],
          win: ['Patience always pays.', 'Like a game of chess.'],
          lose: ['I lacked an answer.', 'Good nerve. I will learn.']
        }
      },
      trampa: {
        name: 'Nix the Shade', style: 'tricky rival · holds mana and surprises',
        lines: {
          start: ['You do not know my hand.', 'Play calmly. I will do better.'],
          taunt: ['Sure that is your best play?', 'I have something for that.'],
          cast: ['Surprise.', 'Just what I needed.'],
          hit: ['Interesting…', 'Noted. And returned.'],
          bigHit: ['Did not see that. Lie: I did.', 'That blow almost exposed me.'],
          kill: ['You fell for it.', 'You never saw the final blow.'],
          lost: ['One bait less.', 'Another piece off the board.'],
          win: ['You never saw the final blow.', 'The bluff was mine.'],
          lose: ['Good bluff.', 'You read me well.']
        }
      },
      codicioso: {
        name: 'Tamsin the Hoarder', style: 'greedy rival · wants cards and big spells',
        lines: {
          start: ['The bigger, the better.', 'I collect victories.'],
          taunt: ['This is worth gold, you know?', 'Almost have what I want.'],
          cast: ['Into the collection!', 'Every card counts.'],
          hit: ['That cost me.', 'Do not touch my treasure.'],
          bigHit: ['My treasure!', 'This gets expensive.'],
          kill: ['In the box with the others.', 'A piece for my display.'],
          lost: ['What a waste.', 'I keep the lesson.'],
          win: ['Everything is mine.', 'As it should be.'],
          lose: ['I keep the lesson.', 'Next time I take it all.']
        }
      }
    },
    fr: {
      bravo: {
        name: 'Reyna la Téméraire', style: 'rivale agressive · attaque à fond',
        lines: {
          start: ['À l’attaque ! Pas question d’attendre.', 'La table est à moi. Suis-moi si tu peux.'],
          taunt: ['Tu joues ou tu regardes ?', 'Ce tour est long, non ?'],
          cast: ['Ça finit vite !', 'Plus de pression. Toujours plus.'],
          hit: ['Bien joué ! Mais pas assez.', 'Une égratignure. Rien de plus.'],
          bigHit: ['Aïe ! Ça fait mal.', 'Tu as entaillé l’armure.'],
          kill: ['Un de moins.', 'La vitesse a un prix.'],
          lost: ['Peu importe. J’en ai d’autres.', 'Ce n’était pas le plan.'],
          win: ['Je te l’ai dit : la vitesse gagne.', 'Tu vois ? Il fallait attaquer.'],
          lose: ['Bien joué… cette fois.', 'J’ai été trop vite.']
        }
      },
      muro: {
        name: 'Maître Oren', style: 'rival défensif · attend son moment',
        lines: {
          start: ['D’abord la défense. Ensuite la frappe.', 'Chaque chose en son temps, jeune héraut.'],
          taunt: ['Patience. Tout arrive.', 'Pas encore.'],
          cast: ['Comme prévu.', 'La préparation gagne les parties.'],
          hit: ['Je note ces dégâts.', 'Calculé. Presque.'],
          bigHit: ['Trop pour mes comptes.', 'Je dois revoir ma défense.'],
          kill: ['Exactement comme prévu.', 'C’était l’erreur que j’attendais.'],
          lost: ['Une pièce de moins. Il reste un plan.', 'Coûteux, mais acceptable.'],
          win: ['La patience paie toujours.', 'Comme une partie d’échecs.'],
          lose: ['Il me manquait une réponse.', 'Bien joué. J’apprendrai.']
        }
      },
      trampa: {
        name: 'Nix, l’Ombre', style: 'rivale rusée · garde du mana et des surprises',
        lines: {
          start: ['Tu ne connais pas ma main.', 'Joue tranquille. Je ferai mieux.'],
          taunt: ['Sûr que c’est ton meilleur coup ?', 'J’ai quelque chose pour ça.'],
          cast: ['Surprise.', 'Juste ce qu’il me fallait.'],
          hit: ['Intéressant…', 'Noté. Et rendu.'],
          bigHit: ['Je ne l’ai pas vu venir. Mensonge : si.', 'Ce coup a failli me démasquer.'],
          kill: ['Tu es tombé dans le piège.', 'Tu n’as pas vu le coup final.'],
          lost: ['Un appât de moins.', 'Encore une pièce hors du plateau.'],
          win: ['Tu n’as jamais vu le coup final.', 'Le bluff était à moi.'],
          lose: ['Beau bluff.', 'Tu m’as bien lu.']
        }
      },
      codicioso: {
        name: 'Tamsin l’Accapareuse', style: 'rivale cupide · cherche des cartes et de gros sorts',
        lines: {
          start: ['Plus c’est gros, mieux c’est.', 'Je collectionne les victoires.'],
          taunt: ['Ça vaut de l’or, tu sais ?', 'J’ai presque ce que je veux.'],
          cast: ['Dans la collection !', 'Chaque carte compte.'],
          hit: ['Ça m’a coûté.', 'Ne touche pas à mon trésor.'],
          bigHit: ['Mon trésor !', 'Ça devient cher.'],
          kill: ['Dans la boîte avec les autres.', 'Une pièce pour ma vitrine.'],
          lost: ['Quel gâchis.', 'Je garde la leçon.'],
          win: ['Tout est à moi.', 'Comme il se doit.'],
          lose: ['Je garde la leçon.', 'La prochaine fois, je prends tout.']
        }
      }
    }
  };

  var IDS = ['bravo', 'muro', 'trampa', 'codicioso'];

  function L(id) {
    var d = TX[LG] || TX.es;
    return d[id] || TX.es[id] || { name: id, style: '', lines: {} };
  }

  /* ---------- estado ---------- */
  var cur = null;         /* id del rival de la partida en curso */
  var lastAt = 0;
  var startedAt = 0;      /* evita elegir dos rivales si se engancha dos veces la misma partida */
  var finishing = false;  /* el cierre de partida puede pasar por varios envoltorios: solo habla el primero */

  function g() { return (typeof G !== 'undefined' && G) ? G : null; }
  function ok() {
    var s = g();
    return !!(s && s.you && s.ai && s.ai.bf);
  }
  function num(n) { return (typeof n === 'number' && isFinite(n)) ? n : 0; }
  function powOf(x) { try { return num(pwOf(x)); } catch (e) { return 0; } }
  function kw(x, k) { try { return !!hasKw(x, k); } catch (e) { return false; } }
  function isCrea(x) { try { return !!isCreature(x); } catch (e) { return false; } }
  function creatureCount(P) { return (P && P.bf) ? P.bf.filter(isCrea).length : 0; }

  function pick() {
    var last = '';
    try { last = localStorage.getItem(KEY_LAST) || ''; } catch (e) {}
    var pool = IDS.filter(function (id) { return id !== last; });
    if (!pool.length) pool = IDS.slice();
    var id = pool[Math.floor(Math.random() * pool.length)];
    try { localStorage.setItem(KEY_LAST, id); } catch (e) {}
    return id;
  }

  /* ---------- voz ---------- */
  function say(kind, force) {
    if (!cur || !ok()) return;
    var now = Date.now();
    if (!force && now - lastAt < COOLDOWN) return;
    var d = L(cur);
    var lines = (d.lines || {})[kind];
    if (!lines || !lines.length) return;
    lastAt = now;
    var txt = lines[Math.floor(Math.random() * lines.length)];
    var full = '«' + d.name + '» ' + txt;
    try { if (typeof logLine === 'function') logLine(full, 'ai'); } catch (e) {}
    try { if (typeof toast === 'function') toast(full, 4200); } catch (e) {}
  }

  function begin() {
    finishing = false;
    if (!ok()) return;
    if (cur && Date.now() - startedAt < 2500) return;
    var s = g();
    /* con el piloto automático no se habla: las partidas de prueba van rápido */
    if (s.auto || window.__simFast) { cur = null; return; }
    cur = pick();
    lastAt = 0;
    startedAt = Date.now();
    var d = L(cur);
    try { if (typeof jBanner === 'function') jBanner(d.name, d.style); } catch (e) {}
    try { if (typeof logLine === 'function') logLine('🎭 ' + d.name + ' · ' + d.style, 'ai'); } catch (e) {}
    setTimeout(function () { say('start', true); }, 1200);
  }

  /* ---------- estilo de la IA (lo llaman ai_upgrade.js) ---------- */
  /* Peso extra al ordenar las cartas de la mano. */
  function castScore(P, card) {
    if (!cur || !ok()) return 0;
    var s = g();
    if (!P || P !== s.ai) return 0;
    var o = String((card && (card.oracle || card.text)) || '').toLowerCase();
    var ty = String((card && (card.type || card.types)) || '').toLowerCase();
    var cost = 0;
    try { cost = num((costOf(card) || {}).generic); } catch (e) { cost = num(card && card.cmc); }
    var tou = num(card && (card.tou || card.toughness));
    switch (cur) {
      case 'bravo':
        return (card && card.creature ? 6 : 0) + (cost <= 3 ? 3 : 0) + (/\bhaste\b|\bprisa\b/.test(o) ? 4 : 0);
      case 'muro':
        return (/destroy target|exile target|counter target/.test(o) ? 9 : 0) +
          (card && card.creature && tou >= 4 ? 5 : 0) - (cost > 4 ? 4 : 0);
      case 'trampa':
        return (/\binstant\b/.test(ty) ? 8 : 0) +
          (/destroy target|exile target|deals? \d+ damage/.test(o) ? 5 : 0);
      case 'codicioso':
        return (/\bdraw\b|\broba\b/.test(o) ? 9 : 0) + (cost >= 4 ? 7 : 0);
    }
    return 0;
  }

  /* Ajusta con quién ataca. `out` es lo que ya eligió la IA y `can`, todo lo que
     puede atacar. Devuelve una lista o null para no tocar nada. */
  function attackChoice(P, out, blockers, can) {
    if (!cur || !ok()) return null;
    var s = g();
    if (!P || P !== s.ai) return null;
    out = Array.isArray(out) ? out : [];
    blockers = Array.isArray(blockers) ? blockers : [];
    can = Array.isArray(can) && can.length ? can : out;
    if (!can.length) return null;
    var top = blockers.reduce(function (m, b) { return Math.max(m, powOf(b)); }, 0);
    var free = function (a) { return kw(a, 'flying') || kw(a, 'menace') || kw(a, 'unblockable'); };
    var res = null;
    if (cur === 'bravo') {
      if (!blockers.length) res = can.slice();
      else {
        res = can.filter(function (a) { return powOf(a) >= top || free(a); });
        if (!res.length) res = can.slice().sort(function (a, b) { return powOf(b) - powOf(a); }).slice(0, 1);
      }
    } else if (cur === 'muro') {
      if (!blockers.length) res = out.slice();
      else {
        res = out.filter(function (a) { return powOf(a) >= top || free(a); });
        if (!res.length) return null;
      }
    } else if (cur === 'trampa') {
      var total = out.reduce(function (n, a) { return n + powOf(a); }, 0);
      if (num(s.you && s.you.life) <= total) return out.slice();   /* golpe final: todo */
      res = out.filter(function (a) { return powOf(a) >= top || free(a); });
      if (!res.length) return null;
    } else {
      return null;   /* codiciosa: ataca como siempre */
    }
    if (typeof s.diff === 'string' && s.diff === 'easy') res = res.filter(function () { return Math.random() < 0.6; });
    return res && res.length ? res : null;
  }

  /* ---------- enganches ---------- */
  function wrapStart() {
    if (typeof startGame !== 'function' || startGame.__rv) return false;
    var base = startGame;
    startGame = async function () {
      var r = await base.apply(this, arguments);
      try { if (ok() && !g().over) begin(); } catch (e) {}
      return r;
    };
    startGame.__rv = true;
    return true;
  }

  function wrapTurn() {
    if (typeof aiTurn !== 'function' || aiTurn.__rv) return false;
    var base = aiTurn;
    aiTurn = async function () {
      try { if (ok() && Math.random() < 0.22) say('taunt'); } catch (e) {}
      return await base.apply(this, arguments);
    };
    aiTurn.__rv = true;
    return true;
  }

  function wrapCast() {
    if (typeof aiCast !== 'function' || aiCast.__rv) return false;
    var base = aiCast;
    aiCast = async function () {
      var r = await base.apply(this, arguments);
      try { if (r > 0 && Math.random() < 0.45) say('cast'); } catch (e) {}
      return r;
    };
    aiCast.__rv = true;
    return true;
  }

  function wrapCombat() {
    if (typeof resolveCombat !== 'function' || resolveCombat.__rv) return false;
    var base = resolveCombat;
    resolveCombat = function (atkP, defP) {
      var s = g();
      var pre = s ? { life: num(s.you && s.you.life), ai: creatureCount(s.ai) } : null;
      var r = base.apply(this, arguments);
      try { if (pre && ok()) afterCombat(atkP, defP, pre); } catch (e) {}
      return r;
    };
    resolveCombat.__rv = true;
    return true;
  }

  function afterCombat(atkP, defP, pre) {
    var s = g();
    if (!s || !cur) return;
    if (atkP === s.ai && defP === s.you) {
      var lost = pre.life - num(s.you.life);
      if (lost >= 4) say('bigHit');
      else if (lost > 0) say('hit');
      if (creatureCount(s.ai) < pre.ai) say('lost');
    } else if (defP === s.ai && atkP === s.you) {
      if (creatureCount(s.ai) < pre.ai) say('lost');
      else say('kill');
    } else if (creatureCount(s.ai) < pre.ai) {
      say('lost');
    }
  }

  function wrapEnd() {
    if (typeof endGame !== 'function' || endGame.__rv) return false;
    var base = endGame;
    endGame = function (winner) {
      var s = g();
      var was = !!(s && s.over) || finishing;
      var id = cur;
      finishing = true;
      var r = base.apply(this, arguments);
      try {
        if (!was && id) {
          cur = id;
          say(winner === 'you' ? 'lose' : 'win', true);
          cur = null;
        }
      } catch (e) {}
      return r;
    };
    endGame.__rv = true;
    return true;
  }

  function install() {
    /* ai_upgrade.js y otras capas sustituyen funciones después de cargar:
       se vuelve a enganchar por encima sin duplicar */
    wrapStart(); wrapTurn(); wrapCast(); wrapCombat(); wrapEnd();
  }

  install();
  setTimeout(install, 900);
  window.addEventListener('load', function () { setTimeout(install, 400); });

  window.RIVAL = {
    version: VERSION,
    ids: IDS.slice(),
    say: say,
    begin: begin,
    castScore: castScore,
    attackChoice: attackChoice,
    get current() { return cur; },
    persona: function (id) { var d = L(id); return { id: id, name: d.name, style: d.style }; }
  };
})();
