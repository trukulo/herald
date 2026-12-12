/* ============================================================
   Mentor de reglas
   Cuando una jugada no es legal, explica el motivo en el momento:
   no es tu turno, combate, tierra ya jugada, falta de maná, el
   heraldo ya está en el campo o la criatura no puede atacar.
   No cambia ninguna regla: solo corta el clic y muestra el porqué.
   ============================================================ */
(function () {
  'use strict';

  var TX = {
    es: {
      brand: 'Mentor',
      close: 'Cerrar',
      turnTitle: 'Ahora no es tu turno',
      turn: 'La IA está jugando. Espera a que te pase el turno.',
      combatTitle: '{c} tendrá que esperar',
      combat: 'En este simulador no se lanzan hechizos durante el combate. Termina el combate y lánzala en la segunda fase principal.',
      landTitle: 'Ya jugaste una tierra',
      land: 'Solo puedes jugar una tierra por turno. Guarda {c} para tu próximo turno.',
      manaTitle: 'Falta maná para {c}',
      mana: '{c} pide {cost} y solo tienes {have} maná disponible. Te falta {list}.',
      color: '{n} maná {c}',
      generic: '{n} maná genérico',
      and: ' y ',
      heraldTitle: 'Tu heraldo ya está en el campo',
      herald: 'Solo puede estar una vez en el campo. Si quieres lanzarlo otra vez, primero debe volver a la zona de mando.',
      attackedTitle: 'Ya atacó',
      attacked: 'Se gira al atacar y se endereza en tu próximo turno.',
      summonTitle: 'Acaba de entrar',
      summon: 'Una criatura sin prisa no puede atacar el turno en que entra al campo.',
      defenderTitle: 'Tiene defensor',
      defender: 'Una criatura con defensor no puede atacar.',
      landTip: 'Tienes una tierra en la mano: bajarla ahora te dará más maná.',
      waitTip: 'Tus tierras se enderezan en tu próximo turno.',
      genericTip: 'Para llegar a {cost}, baja más tierras o usa permanentes que den maná.',
      taxTip: 'Cada vuelta a la zona de mando cuesta {2} más.'
    },
    en: {
      brand: 'Mentor',
      close: 'Close',
      turnTitle: 'It is not your turn',
      turn: 'The AI is playing. Wait until it passes the turn.',
      combatTitle: '{c} has to wait',
      combat: 'This simulator does not cast spells during combat. Finish combat and cast it in the second main phase.',
      landTitle: 'You already played a land',
      land: 'You can play one land per turn. Keep {c} for your next turn.',
      manaTitle: 'Not enough mana for {c}',
      mana: '{c} asks for {cost} and you only have {have} mana available. You are short {list}.',
      color: '{n} {c} mana',
      generic: '{n} generic mana',
      and: ' and ',
      heraldTitle: 'Your herald is already on the battlefield',
      herald: 'It can be on the battlefield only once. To cast it again, it must first return to the command zone.',
      attackedTitle: 'It already attacked',
      attacked: 'It taps to attack and untaps on your next turn.',
      summonTitle: 'It just entered',
      summon: 'A creature without haste cannot attack the turn it enters the battlefield.',
      defenderTitle: 'It has defender',
      defender: 'A creature with defender cannot attack.',
      landTip: 'You have a land in hand: playing it now gives you more mana.',
      waitTip: 'Your lands untap on your next turn.',
      genericTip: 'To reach {cost}, play more lands or use permanents that add mana.',
      taxTip: 'Each return to the command zone adds {2}.'
    },
    fr: {
      brand: 'Mentor',
      close: 'Fermer',
      turnTitle: 'Ce n’est pas ton tour',
      turn: 'L’IA joue. Attends qu’elle te passe le tour.',
      combatTitle: '{c} doit attendre',
      combat: 'Ce simulateur ne lance pas de sorts pendant le combat. Termine le combat et lance-la en seconde phase principale.',
      landTitle: 'Tu as déjà joué un terrain',
      land: 'Tu ne peux jouer qu’un terrain par tour. Garde {c} pour ton prochain tour.',
      manaTitle: 'Pas assez de mana pour {c}',
      mana: '{c} demande {cost} et tu n’as que {have} mana disponible. Il manque {list}.',
      color: '{n} mana {c}',
      generic: '{n} mana générique',
      and: ' et ',
      heraldTitle: 'Ton héraut est déjà sur le champ de bataille',
      herald: 'Il ne peut y être qu’une fois. Pour le lancer encore, il doit d’abord retourner en zone de commandement.',
      attackedTitle: 'Elle a déjà attaqué',
      attacked: 'Elle s’engage en attaquant et se redresse à ton prochain tour.',
      summonTitle: 'Elle vient d’arriver',
      summon: 'Une créature sans célérité ne peut pas attaquer le tour où elle arrive.',
      defenderTitle: 'Elle a défenseur',
      defender: 'Une créature avec défenseur ne peut pas attaquer.',
      landTip: 'Tu as un terrain en main : le poser te donnera plus de mana.',
      waitTip: 'Tes terrains se redressent à ton prochain tour.',
      genericTip: 'Pour atteindre {cost}, pose plus de terrains ou utilise des permanents qui donnent du mana.',
      taxTip: 'Chaque retour en zone de commandement coûte {2} de plus.'
    }
  };

  function lang() {
    try { return (typeof LANG === 'string' && LANG) || (document.documentElement.lang || 'es').slice(0, 2); }
    catch (e) { return 'es'; }
  }
  function T(k, vars) {
    var d = TX[lang()] || TX.es;
    var s = d[k] || TX.es[k] || k;
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, key) { return vars[key] == null ? m : vars[key]; });
    return s;
  }

  var COLNAME = {
    es: { W: 'blanco', U: 'azul', B: 'negro', R: 'rojo', G: 'verde' },
    en: { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' },
    fr: { W: 'blanc', U: 'bleu', B: 'noir', R: 'rouge', G: 'vert' }
  };
  function colorName(c) {
    var d = COLNAME[lang()] || COLNAME.es;
    return d[c] || c;
  }

  function nameOf(card) {
    try { return cardName(card); } catch (e) { return String((card && card.name) || ''); }
  }

  /* ---------- maná ---------- */

  /* mismas fuentes que payMana: permanentes sin girar y criaturas sin mareo */
  function unitsOf(P) {
    var out = [];
    (P && P.bf || []).forEach(function (x) {
      if (!x || x.tapped) return;
      try { if (isCreature(x) && x.summoning) return; } catch (e) {}
      var us = [];
      try { us = manaUnits(x) || []; } catch (e) { us = []; }
      us.forEach(function (u) { out.push(u.slice()); });
    });
    return out;
  }

  function deficit(P, cost, extra) {
    var units = unitsOf(P);
    var have = units.length;
    var need = Object.assign({}, cost.colors || {});
    var miss = {};
    Object.keys(need).forEach(function (col) {
      for (var i = 0; i < need[col]; i++) {
        var bi = -1, bl = 99;
        units.forEach(function (u, j) {
          if (u.indexOf(col) >= 0 && u.length < bl) { bl = u.length; bi = j; }
        });
        if (bi < 0) miss[col] = (miss[col] || 0) + 1;
        else units.splice(bi, 1);
      }
    });
    var gen = (cost.generic || 0) + (extra || 0);
    var missGen = Math.max(0, gen - units.length);
    var total_need = gen;
    Object.keys(cost.colors || {}).forEach(function (c) { total_need += cost.colors[c]; });
    return { have: have, need: total_need, miss: miss, missGen: missGen };
  }

  function listText(d) {
    var parts = [];
    ['W', 'U', 'B', 'R', 'G'].forEach(function (c) {
      if (d.miss[c]) parts.push(T('color', { n: d.miss[c], c: colorName(c) }));
    });
    if (d.missGen) parts.push(T('generic', { n: d.missGen }));
    return parts.join(T('and'));
  }

  function landHint(P) {
    try {
      if (P && !P.landPlayed && (P.hand || []).some(function (n) { return cardOfSafe(n).land; })) return T('landTip');
    } catch (e) {}
    return T('waitTip');
  }

  /* ---------- motivos ---------- */

  function game() {
    try { return (typeof G !== 'undefined' && G) || null; } catch (e) { return null; }
  }

  function quickCard(card) {
    try { return !!(isInstantCard(card) || hasFlashCard(card)); } catch (e) { return false; }
  }

  /* la jugada ya es legal para el motor: no hay nada que explicar */
  function legal(card) {
    try { return !!(typeof handOk === 'function' && handOk(card)); } catch (e) { return false; }
  }

  function manaInfo(P, card, extra, prefixTip) {
    var cost = costOf(card);
    var d = deficit(P, cost, extra || 0);
    var nm = nameOf(card);
    return {
      why: 'mana', title: T('manaTitle', { c: nm }),
      reason: T('mana', { c: nm, cost: costText(card, extra || 0), have: d.have, list: listText(d) }),
      tip: (prefixTip ? T('taxTip') + ' ' : '') + landHint(P)
    };
  }

  /* devuelve { title, reason, tip, why } o null si no hay nada que explicar */
  function whyFor(kind, opt) {
    opt = opt || {};
    var s = game();
    if (!s || !s.you || s.over) return null;
    var P = s.you;
    var card = opt.card || null;
    var nm = card ? nameOf(card) : '';

    if (kind === 'attack') {
      if (opt.reason === 'attacked') return { why: 'attacked', title: T('attackedTitle'), reason: T('attacked'), tip: '' };
      if (opt.reason === 'summon') return { why: 'summon', title: T('summonTitle'), reason: T('summon'), tip: '' };
      if (opt.reason === 'defender') return { why: 'defender', title: T('defenderTitle'), reason: T('defender'), tip: '' };
      return null;
    }

    if (kind === 'herald') {
      if (!card) return null;
      if (P.bf && P.bf.some(function (x) { return x && x._cmd; })) {
        return { why: 'herald', title: T('heraldTitle'), reason: T('herald'), tip: '' };
      }
      var ex = (P.cmdCount || 0) * 2;
      var ce = costOf(card);
      if (s.turn !== 'you') return { why: 'turn', title: T('turnTitle'), reason: T('turn'), tip: '' };
      if (s.phase === 'combat') return { why: 'combat', title: T('combatTitle', { c: nm }), reason: T('combat'), tip: '' };
      if (!canPay(P, ce, ex)) return manaInfo(P, card, ex, true);
      return null;
    }

    if (!card) return null;
    if (legal(card)) return null;

    if (card.land) {
      if (P.landPlayed) return { why: 'land', title: T('landTitle'), reason: T('land', { c: nm }), tip: '' };
      if (s.turn !== 'you') return { why: 'turn', title: T('turnTitle'), reason: T('turn'), tip: '' };
      if (s.phase === 'combat') return { why: 'combat', title: T('combatTitle', { c: nm }), reason: T('combat'), tip: '' };
      return null;
    }

    var quick = quickCard(card);
    if (s.turn !== 'you' && !quick) return { why: 'turn', title: T('turnTitle'), reason: T('turn'), tip: '' };
    if (s.phase === 'combat' && !quick) return { why: 'combat', title: T('combatTitle', { c: nm }), reason: T('combat'), tip: '' };
    if (!canPay(P, costOf(card), 0)) return manaInfo(P, card, 0, false);
    return null;
  }

  /* ---------- panel ---------- */

  var hideTimer = null;

  function box() {
    var b = document.getElementById('hmTip');
    if (b) return b;
    b = document.createElement('div');
    b.id = 'hmTip';
    b.setAttribute('role', 'status');
    b.setAttribute('aria-live', 'polite');
    b.innerHTML = '<div class="hm-head"><span class="hm-brand"></span><span class="hm-card"></span>'
      + '<button type="button" class="hm-x"></button></div>'
      + '<p class="hm-reason"></p><p class="hm-tip"></p>';
    b.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t && t.closest && t.closest('.hm-x')) { hide(); ev.preventDefault(); ev.stopPropagation(); }
    });
    document.body.appendChild(b);
    return b;
  }

  function show(info, cardName) {
    if (!info) return null;
    var b = box();
    b.querySelector('.hm-brand').textContent = T('brand');
    var cn = b.querySelector('.hm-card');
    cn.textContent = cardName || '';
    cn.style.display = cardName ? '' : 'none';
    var x = b.querySelector('.hm-x');
    x.textContent = '×';
    x.title = T('close');
    x.setAttribute('aria-label', T('close'));
    b.querySelector('.hm-reason').textContent = info.reason || '';
    var tip = b.querySelector('.hm-tip');
    tip.textContent = info.tip || '';
    tip.style.display = info.tip ? '' : 'none';
    b.setAttribute('data-why', info.why || '');
    b.classList.add('on');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 9000);
    return b;
  }

  function hide() {
    clearTimeout(hideTimer);
    var b = document.getElementById('hmTip');
    if (b) b.classList.remove('on');
  }

  /* ---------- clics ---------- */

  /* El mentor no corta ningún clic: solo mira y avisa. Así el zoom, el menú
     de la carta y los botones siguen funcionando como siempre. */
  function silent() {
    var s = game();
    return !s || !s.you || s.over || s.auto || !!window.__simFast;
  }

  function onHand(el) {
    var s = game();
    if (!s || !s.you || !s.you.hand) return;
    var nm = el.dataset && el.dataset.nm;
    var card = nm ? cardOfSafe(nm) : null;
    if (!card) return;
    var info = whyFor('spell', { card: card });
    if (info) show(info, nameOf(card));
  }

  function onCmd() {
    var s = game();
    if (!s || !s.you) return;
    var card = s.you.cmd && s.you.cmd.name ? cardOfSafe(s.you.cmd.name) : null;
    if (!card) return;
    var info = whyFor('herald', { card: card });
    if (info) show(info, nameOf(card));
  }

  function onAttack(el) {
    var s = game();
    if (!s || !s.you || s.over) return;
    if (s.turn !== 'you' || s.phase !== 'combat') return;
    var id = +el.dataset.perm;
    var c = (s.you.bf || []).find(function (x) { return String(x.id) === String(id); });
    if (!c || !c.card) return;
    try { if (!isCreature(c)) return; } catch (e) { return; }
    var why = null;
    if (c.tapped) why = 'attacked';
    else if (c.summoning) why = 'summon';
    else { try { if (hasKw(c, 'defender')) why = 'defender'; } catch (e) {} }
    if (!why) return;
    var info = whyFor('attack', { card: c.card, reason: why });
    if (info) show(info, nameOf(c.card));
  }

  function install() {
    document.addEventListener('click', function (ev) {
      if (silent()) return;
      var tgt = ev.target;
      if (!tgt || !tgt.closest) return;
      var hand = tgt.closest('#jYouHand .hcard');
      if (hand) return onHand(hand);
      var cmd = tgt.closest('#jCmd');
      if (cmd) return onCmd();
      var bf = tgt.closest('#jYouBf .bcard');
      if (bf) return onAttack(bf);
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') hide();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();

  window.__heraldMentor = { why: whyFor, show: show, hide: hide, units: unitsOf, deficit: deficit };
})();
