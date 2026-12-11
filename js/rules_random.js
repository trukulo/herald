/* ============================================================
   rules-random · «at random» (9 cartas de DOM, ELD, IKO, ONE, SNC, THB)
   ------------------------------------------------------------
   El motor nunca elegía al azar: repetía el efecto con el primer
   elemento de la lista. Esta capa añade el azar a las nueve cartas
   de los 16 sets que lo piden:

     1. Descarte al azar. Urgoros, the Empty One y Skullknocker Ogre:
        «that player discards a card at random». Se ejecuta al hacer
        daño de combate a un jugador, con el puente
        `combatDamageTriggers` (que sí es global).
     2. Outlaws' Merriment: al comienzo del mantenimiento, un modo
        al azar y la ficha 3/1, 2/1 o 1/2 que toca.
     3. Crystalline Giant: al comienzo del combate, un tipo de
        contador al azar que no tenga, y se pone. Las palabras
        clave del contador se guardan en `perm.card.kw`; el +1/+1
        se suma con `addCtr`.
     4. Gallia of the Endless Dance: los otros Sátiros llevan
        +1/+1 y prisa (se recalcula al pintar) y, al atacar con
        tres o más criaturas, descarta una carta al azar y roba dos.
     5. Haktos the Unscarred: al entrar elige 2, 3 o 4 al azar y
        tiene protección de cada valor de maná distinto del elegido.
     6. Capricious Hellraiser: cuesta {3} menos con nueve o más
        cartas en el cementerio; al entrar exilia tres cartas al
        azar, copia una que no sea criatura ni tierra y la lanza
        sin pagar.
     7. Arcane Bombardment: al lanzar tu primer instantáneo o
        conjuro del turno, exilia uno al azar del cementerio y
        lanza copias de todas las cartas exiliadas con él.
     8. Haphazard Bombardment: «destroy one of those permanents at
        random» ya lo resuelve `rules_bombardment.js`; esta capa
        no lo repite.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - El azar se lee en `window.RDM.rand` para que las pruebas lo
       puedan fijar; en la partida es `Math.random`.
     - «You may discard» de Gallia se toma siempre que haya mano:
       el motor no pregunta por una acción opcional.
     - Haktos solo se protege en el combate (`combatProtects`): el
       daño de un hechizo dirigido sigue pasando.
     - Las copias de Arcane y Hellraiser se resuelven con
       `applySpell` sin pagar; no se copia el texto «choose new
       targets».
     - La ficha de 1/2 Pícaro de Outlaws hace su 1 de daño al
       rival, no a un objetivo elegido.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-random 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (G && P === G.you) ? 'you' : 'ai';
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const other = P => (P === G.you ? G.ai : G.you);
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const cardSafe = nm => { try { return typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null; } catch (e) { return null; } };

  /* el azar pasa por `window.RDM.rand` para que las pruebas puedan fijarlo */
  function rnd() {
    try { if (window.RDM && typeof window.RDM.rand === 'function') return window.RDM.rand(); } catch (e) {}
    return Math.random();
  }
  const pick = arr => (arr && arr.length ? arr[Math.min(arr.length - 1, Math.floor(rnd() * arr.length))] : null);

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rdm.random': 'al azar',
        'rdm.discard': '{c}: {p} descarta {n} al azar.',
        'rdm.discardNone': '{c}: {p} no tiene cartas que descartar.',
        'rdm.drawOne': '{c}: {p} roba una carta.',
        'rdm.outlaws': "Outlaws' Merriment: sale la ficha {t}.",
        'rdm.giant': '{c}: contador {k} al azar.',
        'rdm.giantPlus': '{c}: un contador +1/+1 al azar.',
        'rdm.hellCost': 'Capricious Hellraiser cuesta {n} menos.',
        'rdm.hellExile': 'Capricious Hellraiser exilia {n} cartas al azar del cementerio.',
        'rdm.hellCast': 'Capricious Hellraiser lanza una copia de {c} sin pagar.',
        'rdm.arcaneExile': 'Arcane Bombardment exilia {c} al azar del cementerio.',
        'rdm.arcaneCast': 'Arcane Bombardment lanza una copia de {c}.',
        'rdm.gallia': 'Gallia: descarta {c} al azar y roba dos.',
        'rdm.haktos': 'Haktos elige {n} al azar.'
      });
      Object.assign(I18N.en, {
        'rdm.random': 'at random',
        'rdm.discard': '{c}: {p} discards {n} at random.',
        'rdm.discardNone': '{c}: {p} has no card to discard.',
        'rdm.drawOne': '{c}: {p} draws a card.',
        'rdm.outlaws': "Outlaws' Merriment rolls {t}.",
        'rdm.giant': '{c}: random {k} counter.',
        'rdm.giantPlus': '{c}: a random +1/+1 counter.',
        'rdm.hellCost': 'Capricious Hellraiser costs {n} less.',
        'rdm.hellExile': 'Capricious Hellraiser exiles {n} random cards from the graveyard.',
        'rdm.hellCast': 'Capricious Hellraiser casts a copy of {c} without paying.',
        'rdm.arcaneExile': 'Arcane Bombardment exiles {c} at random from the graveyard.',
        'rdm.arcaneCast': 'Arcane Bombardment casts a copy of {c}.',
        'rdm.gallia': 'Gallia: discard {c} at random and draw two.',
        'rdm.haktos': 'Haktos picks {n} at random.'
      });
      Object.assign(I18N.fr, {
        'rdm.random': 'au hasard',
        'rdm.discard': '{c} : {p} défausse {n} au hasard.',
        'rdm.discardNone': '{c} : {p} n\'a pas de carte à défausser.',
        'rdm.drawOne': '{c} : {p} pioche une carte.',
        'rdm.outlaws': "Outlaws' Merriment : le jeton {t} sort.",
        'rdm.giant': '{c} : marqueur {k} au hasard.',
        'rdm.giantPlus': '{c} : un marqueur +1/+1 au hasard.',
        'rdm.hellCost': 'Capricious Hellraiser coûte {n} de moins.',
        'rdm.hellExile': 'Capricious Hellraiser exile {n} cartes au hasard du cimetière.',
        'rdm.hellCast': 'Capricious Hellraiser lance une copie de {c} sans payer.',
        'rdm.arcaneExile': 'Arcane Bombardment exile {c} au hasard du cimetière.',
        'rdm.arcaneCast': 'Arcane Bombardment lance une copie de {c}.',
        'rdm.gallia': 'Gallia : défausse {c} au hasard et pioche deux.',
        'rdm.haktos': 'Haktos choisit {n} au hasard.'
      });
    }
  } catch (e) {}

  /* ============================================================
     HERRAMIENTAS
     ============================================================ */
  function drawN(P, n) {
    if (!P || !n) return 0;
    try { if (typeof draw === 'function') { draw(P, n); return n; } } catch (e) {}
    for (let i = 0; i < n; i++) {
      if ((P.lib || []).length) P.hand.push(P.lib.shift());
    }
    return n;
  }

  function discardRandom(P) {
    if (!P || !(P.hand || []).length) return null;
    const i = Math.min(P.hand.length - 1, Math.floor(rnd() * P.hand.length));
    const nm = P.hand.splice(i, 1)[0];
    P.gy = P.gy || [];
    P.gy.push(nm);
    return nm;
  }

  function isInstantOrSorc(card) {
    return !!(card && /instant|sorcery/i.test(String(card.type || '')));
  }

  /* ============================================================
     1 · DESCARTE AL AZAR POR DAÑO DE COMBATE
     ============================================================ */
  const URGOROS = /urgoros, the empty one/;
  const OGRE = /skullknocker ogre/;

  function isCombatDiscarder(card) {
    const nm = low(card && card.name);
    if (!URGOROS.test(nm) && !OGRE.test(nm)) return false;
    return /deals combat damage to a player|deals damage to an opponent/i.test(enText(card));
  }

  function combatDiscard(P, perm) {
    const foe = other(P);
    if (!P || !foe) return 0;
    const nm = discardRandom(foe);
    if (nm) {
      log(T('rdm.discard', { c: nameOf(perm), p: foe.name || (foe === G.you ? 'You' : 'AI'), n: nm }), who(P));
      if (OGRE.test(low(perm.card.name))) {
        drawN(foe, 1);
        log(T('rdm.drawOne', { c: nameOf(perm), p: foe.name || '' }), who(P));
      }
    } else {
      log(T('rdm.discardNone', { c: nameOf(perm), p: foe.name || '' }), who(P));
      if (URGOROS.test(low(perm.card.name))) {
        drawN(P, 1);
        log(T('rdm.drawOne', { c: nameOf(perm), p: P.name || '' }), who(P));
      }
    }
    paint();
    return 1;
  }

  if (typeof combatDamageTriggers === 'function') {
    const base = combatDamageTriggers;
    combatDamageTriggers = function (P, attackers, connected) {
      const list = Array.isArray(attackers) ? attackers : [];
      const special = list.filter(a => a && a.card && connected && connected.has && connected.has(a.id) && isCombatDiscarder(a.card));
      if (!special.length) return base.apply(this, arguments);
      const rest = list.filter(a => special.indexOf(a) < 0);
      const r = rest.length ? base.call(this, P, rest, connected) : 0;
      special.forEach(a => { try { combatDiscard(P, a); } catch (e) {} });
      return r;
    };
  }

  /* ============================================================
     2 · OUTLAWS' MERRIMENT
     ============================================================ */
  const OUTLAWS = /outlaws' merriment/;
  const OUTLAW_MODES = [
    { name: 'Human Warrior', pt: { p: 3, t: 1 }, kw: ['trample', 'haste'], oracle: '', dmg: 0 },
    { name: 'Human Cleric', pt: { p: 2, t: 1 }, kw: ['lifelink', 'haste'], oracle: '', dmg: 0 },
    { name: 'Human Rogue', pt: { p: 1, t: 2 }, kw: ['haste'], dmg: 1,
      oracle: 'When this token enters, it deals 1 damage to target opponent.' }
  ];

  function outlaws(P) {
    if (!P || !P.bf) return 0;
    if (!P.bf.some(x => x && x.card && OUTLAWS.test(low(x.card.name)))) return 0;
    const m = pick(OUTLAW_MODES);
    let perm = null;
    try {
      if (typeof spawnToken === 'function') {
        perm = spawnToken(P, { name: m.name, creature: true, cols: ['R', 'W'], pt: { p: m.pt.p, t: m.pt.t }, kw: m.kw.slice() });
      }
    } catch (e) { perm = null; }
    if (perm && perm.card) {
      if (m.oracle) perm.card.oracle = m.oracle;
      if (m.dmg) {
        const foe = other(P);
        if (foe) foe.life = (Number(foe.life) || 0) - m.dmg;
      }
    }
    log(T('rdm.outlaws', { t: m.name }), who(P));
    paint();
    return 1;
  }

  if (typeof upkeepTriggers === 'function') {
    const base = upkeepTriggers;
    upkeepTriggers = function (P) {
      const r = base.apply(this, arguments);
      try { if (P && !(G && G.over)) outlaws(P); } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     3 · CRYSTALLINE GIANT
     ============================================================ */
  const GIANT = /crystalline giant/;
  const GIANT_KW = ['flying', 'first strike', 'deathtouch', 'hexproof', 'lifelink', 'menace', 'reach', 'trample', 'vigilance'];

  function giantHasPlus(perm) {
    return (Number(perm.ctr) || 0) > 0 || !!perm._rdmPlus;
  }

  function giantTick(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.forEach(perm => {
      if (!perm || !perm.card || !GIANT.test(low(perm.card.name))) return;
      const have = (perm.card.kw || []).map(low);
      const opts = GIANT_KW.filter(k => have.indexOf(k) < 0);
      if (!giantHasPlus(perm)) opts.push('+1/+1');
      if (!opts.length) return;
      const k = pick(opts);
      if (k === '+1/+1') {
        perm._rdmPlus = true;
        if (typeof addCtr === 'function') addCtr(perm, 1);
        else { perm.a = (Number(perm.a) || 0) + 1; perm.b = (Number(perm.b) || 0) + 1; }
        log(T('rdm.giantPlus', { c: nameOf(perm) }), who(P));
      } else {
        perm.card = Object.assign({}, perm.card, { kw: have.concat([k]) });
        perm._rdmKw = (perm._rdmKw || []).concat([k]);
        log(T('rdm.giant', { c: nameOf(perm), k: k }), who(P));
      }
      n++;
    });
    if (n) paint();
    return n;
  }

  if (typeof beginCombat === 'function') {
    const base = beginCombat;
    beginCombat = function () {
      try {
        const P = (G && G.turn === 'ai') ? G.ai : G.you;
        if (P) giantTick(P);
      } catch (e) {}
      return base.apply(this, arguments);
    };
  }

  /* ============================================================
     4 · GALLIA OF THE ENDLESS DANCE
     ============================================================ */
  const GALLIA = /gallia of the endless dance/;

  function galliaStatics(P) {
    if (!P || !P.bf) return 0;
    const on = P.bf.some(x => x && x.card && GALLIA.test(low(x.card.name)));
    let n = 0;
    P.bf.forEach(x => {
      if (!x || !x.card) return;
      if (GALLIA.test(low(x.card.name))) return;
      const satyr = /satyr/i.test(String(x.card.type || ''));
      const want = !!(on && satyr);
      if (!!x._rdmGalOn !== want) {
        const d = want ? 1 : -1;
        x.a = (Number(x.a) || 0) + d;
        x.b = (Number(x.b) || 0) + d;
        x._rdmGalOn = want;
        n++;
      }
      const have = (x.card.kw || []).map(low);
      const hasHaste = have.indexOf('haste') >= 0;
      if (want && !hasHaste) {
        x.card = Object.assign({}, x.card, { kw: (x.card.kw || []).concat(['haste']) });
        x._rdmGalHaste = true;
        n++;
      } else if (!want && x._rdmGalHaste) {
        x.card = Object.assign({}, x.card, { kw: (x.card.kw || []).filter(k => low(k) !== 'haste') });
        x._rdmGalHaste = false;
        n++;
      }
    });
    return n;
  }

  if (typeof renderBoard === 'function') {
    const base = renderBoard;
    renderBoard = function () {
      try {
        if (G.you) galliaStatics(G.you);
        if (G.ai) galliaStatics(G.ai);
      } catch (e) {}
      return base.apply(this, arguments);
    };
  }

  function galliaAttack(atkP, attackers) {
    if (!atkP || !atkP.bf) return 0;
    const gal = atkP.bf.find(x => x && x.card && GALLIA.test(low(x.card.name)));
    const list = Array.isArray(attackers) ? attackers : [];
    if (!gal || list.length < 3) return 0;
    const key = (G && G.turnNo) || 0;
    if (gal._rdmGalTurn === key) return 0;
    gal._rdmGalTurn = key;
    const nm = discardRandom(atkP);
    if (!nm) return 0;
    log(T('rdm.gallia', { c: nm }), who(atkP));
    drawN(atkP, 2);
    paint();
    return 1;
  }

  if (typeof resolveCombat === 'function') {
    const base = resolveCombat;
    resolveCombat = function (atkP, defP, attackers, blocks) {
      const r = base.apply(this, arguments);
      try { galliaAttack(atkP, attackers); } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     5 · HAKTOS THE UNSCARRED
     ============================================================ */
  const HAKTOS = /haktos the unscarred/;

  function haktosEnter(P, perm) {
    if (!perm || !perm.card) return 0;
    const n = pick([2, 3, 4]);
    perm._haktos = n;
    perm.card = Object.assign({}, perm.card, { _haktos: n });
    log(T('rdm.haktos', { n: n }), who(P));
    return n;
  }

  if (typeof applyTrigger === 'function') {
    const base = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      try {
        if (kind === 'etb' && perm && perm.card && perm._haktos == null && HAKTOS.test(low(perm.card.name))) {
          haktosEnter(P, perm);
          return 0;
        }
      } catch (e) {}
      return base.apply(this, arguments);
    };
  }

  /* protección de cada valor de maná distinto del elegido (solo combate) */
  if (typeof window !== 'undefined' && typeof window.combatProtects === 'function') {
    const base = window.combatProtects;
    window.combatProtects = function (tgt, src) {
      try {
        if (tgt && tgt._haktos != null && src) {
          const mv = Number(src.cmc) || 0;
          if (mv !== tgt._haktos) return true;
        }
      } catch (e) {}
      return base.apply(this, arguments);
    };
  }

  /* ============================================================
     6 · CAPRICIOUS HELLRAISER
     ============================================================ */
  const HELL = /capricious hellraiser/;
  const HELL_COST = /costs \{3\} less to cast if you have nine or more cards in your graveyard/i;

  function casterOf(card) {
    const nm = low(card && card.name);
    for (const P of [G.you, G.ai]) {
      if (!P) continue;
      if ((P.hand || []).some(x => low((x && x.name) || x) === nm)) return P;
      if ((P.gy || []).some(x => low((x && x.name) || x) === nm)) return P;
    }
    return G.turn === 'ai' ? G.ai : G.you;
  }

  function hellraiserCost(card, P) {
    if (!HELL_COST.test(enText(card))) return 0;
    return (P && (P.gy || []).length >= 9) ? 3 : 0;
  }

  function hellraiserEtb(P, card) {
    const gy = (P.gy || []).slice();
    if (!gy.length) return 0;
    const exiled = [];
    for (let i = 0; i < 3 && gy.length; i++) {
      const j = Math.min(gy.length - 1, Math.floor(rnd() * gy.length));
      exiled.push(gy.splice(j, 1)[0]);
    }
    P.gy = gy;
    P.exile = P.exile || [];
    exiled.forEach(nm => P.exile.push(nm));
    log(T('rdm.hellExile', { n: exiled.length }), who(P));
    const cands = exiled.map(cardSafe).filter(c => c && !c.creature && !c.land && !/creature|land/i.test(String(c.type || '')));
    const cp = pick(cands);
    if (cp) {
      log(T('rdm.hellCast', { c: nameOf(cp) }), who(P));
      try { if (typeof applySpell === 'function') applySpell(P, cp, nameOf(cp), true); } catch (e) {}
    }
    paint();
    return exiled.length;
  }

  if (typeof costOf === 'function') {
    const base = costOf;
    costOf = function (card) {
      const c = base.apply(this, arguments);
      try {
        const P = casterOf(card);
        const n = hellraiserCost(card, P);
        if (n && c && typeof c === 'object') {
          c.generic = Math.max(0, (Number(c.generic) || 0) - n);
          log(T('rdm.hellCost', { n: n }), who(P));
        }
      } catch (e) {}
      return c;
    };
  }

  /* ============================================================
     7 · ARCANE BOMBARDMENT
     ============================================================ */
  const ARCANE = /arcane bombardment/;

  function arcane(P, card) {
    if (!P || !card || !isInstantOrSorc(card)) return 0;
    const perm = (P.bf || []).find(x => x && x.card && ARCANE.test(low(x.card.name)));
    if (!perm) return 0;
    const key = (G && G.turnNo) || 0;
    if (perm._rdmTurn === key) return 0;
    perm._rdmTurn = key;
    perm._rdmArc = perm._rdmArc || [];
    const pool = (P.gy || []).filter(nm => isInstantOrSorc(cardSafe(nm)) && perm._rdmArc.indexOf(nm) < 0);
    const nm = pick(pool);
    if (nm) {
      P.gy.splice(P.gy.indexOf(nm), 1);
      perm._rdmArc.push(nm);
      log(T('rdm.arcaneExile', { c: nm }), who(P));
    }
    perm._rdmArc.slice().forEach(x => {
      const c = cardSafe(x);
      if (!c) return;
      log(T('rdm.arcaneCast', { c: nameOf(c) }), who(P));
      try { if (typeof applySpell === 'function') applySpell(P, c, nameOf(c), true); } catch (e) {}
    });
    paint();
    return 1;
  }

  if (typeof playFromHand === 'function') {
    const base = playFromHand;
    playFromHand = function (P, idx) {
      let card = null;
      try { if (P && idx >= 0 && P.hand) card = cardSafe(P.hand[idx]); } catch (e) { card = null; }
      const r = base.apply(this, arguments);
      try { if (card && !card.land) arcane(P, card); } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     CLÁUSULAS DE TEXTO (Hellraiser)
     ============================================================ */
  if (typeof applySpell === 'function') {
    const base = applySpell;
    applySpell = function (P, card) {
      if (!P || !card) return base.apply(this, arguments);
      const t0 = low(enText(card));
      if (HELL_COST.test(t0) && /exile three cards at random from your graveyard/.test(t0)) {
        try { hellraiserEtb(P, card); } catch (e) {}
        return true;
      }
      return base.apply(this, arguments);
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RDM = {
    version: VERSION, rand: null, pick, rnd, discardRandom, drawN,
    isCombatDiscarder, combatDiscard, outlaws, OUTLAW_MODES,
    giantTick, GIANT_KW, galliaStatics, galliaAttack,
    haktosEnter, hellraiserCost, hellraiserEtb, arcane, isInstantOrSorc
  };
})();
