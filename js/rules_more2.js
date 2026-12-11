/* ============================================================
   rules-more2 · Huecos medidos de los 16 sets
   ------------------------------------------------------------
   1. Survival (DSK, 13 cartas)
      «Survival — At the beginning of your second main phase, if
      this creature is tapped, <efecto>.» Se dispara al entrar en
      la segunda fase principal, una vez por turno, y pasa el
      efecto a `applySpell`.

   2. Compleated (ONE y DMU, 7 planeswalkers)
      «{G/W/P} can be paid with {G}, {W}, or 2 life. If life was
      paid, this planeswalker enters with two fewer loyalty
      counters.» Si no hay fuente del color, se pagan 2 vidas por
      cada símbolo Phyrexian y la lealtad baja 2 por cada uno.

   3. «This creature can't block» (78 cartas)
      `hasKw(x, "can't block")` ya se consulta al declarar
      bloqueadores (la mesa y la IA), pero la frase no es una
      palabra clave impresa. La capa la lee del texto, también la
      de un Aura anexada («Enchanted creature can't block»).

   4. «Loses all abilities» (20 cartas)
      Un Aura anexada o un efecto del turno quita palabras clave
      y texto a la criatura: se cambia una copia de `perm.card`.

   5. «Draw N cards, then discard M cards» (60 cartas)
      El motor gastaba solo el descarte, porque esa rama iba antes
      que la de robar. La capa hace las dos acciones.

   6. «Enters with N -1/-1 counters» (17 cartas)
      `instantiate` pone los contadores con `addCtr`, que ya anula
      +1/+1 y deja morir a la 0/0.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - Compleated paga con vida cuando no hay fuente del color,
       sin preguntar; el símbolo Phyrexian cuesta además 1 genérico
       (lo cobra `costOf`).
     - «Loses all abilities» no apaga las habilidades activadas de
       la mesa de juego, solo las palabras clave y el texto estático.
     - Survival solo mira si la criatura está girada al empezar la
       segunda fase principal; no hay ventana de respuesta.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-more2 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const num = w => {
    const s = low(w);
    if (/^\d+$/.test(s)) return +s;
    return NUM[s] || 1;
  };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'm2.survival': 'Survival: {c} está girada y dispara su efecto.',
        'm2.compleated': 'Compleated: pagas {n} vidas y {c} entra con {l} de lealtad.',
        'm2.drawDiscard': 'Robas {n} y descartas {m}.'
      });
      Object.assign(I18N.en, {
        'm2.survival': 'Survival: {c} is tapped and its effect triggers.',
        'm2.compleated': 'Compleated: you pay {n} life and {c} enters with {l} loyalty.',
        'm2.drawDiscard': 'You draw {n} and discard {m}.'
      });
      Object.assign(I18N.fr, {
        'm2.survival': 'Survival : {c} est engagée et son effet se déclenche.',
        'm2.compleated': 'Compleated : vous payez {n} points de vie et {c} arrive avec {l} de loyauté.',
        'm2.drawDiscard': 'Vous piochez {n} et défaussez {m}.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · SURVIVAL
     ============================================================ */
  function survivalEffect(text) {
    const m = String(text || '').match(
      /survival\s*[—-]\s*at the beginning of your second main phase, if [^,]+,?\s*([^.\n]+)\.?/i);
    return m ? m[1].trim() : null;
  }

  function runSurvival(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.slice().forEach(perm => {
      if (!perm || !perm.card || !isCrea(perm) || !perm.tapped) return;
      const eff = survivalEffect(enText(perm.card));
      if (!eff) return;
      if (perm._survTurn === ((G && G.turnNo) || 0)) return;
      perm._survTurn = (G && G.turnNo) || 0;
      log(T('m2.survival', { c: nameOf(perm) }), who(P));
      try {
        if (typeof applySpell === 'function') applySpell(P, Object.assign({}, perm.card, { oracle: eff + '.' }), nameOf(perm), true);
      } catch (e) {}
      n++;
    });
    if (n) paint();
    return n;
  }

  if (typeof renderPhase === 'function') {
    const phBase = renderPhase;
    renderPhase = function () {
      const r = phBase.apply(this, arguments);
      try {
        if (G && G.phase === 'main2' && G._survTurnNo !== G.turnNo) {
          G._survTurnNo = G.turnNo;
          runSurvival(G.turn === 'ai' ? G.ai : G.you);
        }
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     2 · COMPLEATED
     ============================================================ */
  function phyrexianSymbols(card) {
    const out = [];
    String((card && card.mana) || '').replace(/\{([^}]+)\}/g, (all, sym) => {
      const parts = String(sym).toUpperCase().split('/');
      if (parts.length > 1 && parts.indexOf('P') >= 0) {
        const cols = parts.filter(p => 'WUBRG'.indexOf(p) >= 0);
        if (cols.length) out.push(cols);
      }
      return all;
    });
    return out;
  }

  function freeSources(P, col) {
    let n = 0;
    ((P && P.bf) || []).forEach(x => {
      if (!x || x.tapped || !x.card) return;
      let colors = [];
      try { colors = typeof manaOf === 'function' ? manaOf(x) : []; } catch (e) { colors = []; }
      if ((colors || []).indexOf(col) >= 0) n++;
    });
    return n;
  }

  function isPW(c) {
    return !!c && /planeswalker/i.test(String(c.type || ''));
  }

  function compleatedPaid(P, card) {
    if (!P || !card || !/compleated/i.test(enText(card))) return 0;
    const syms = phyrexianSymbols(card);
    if (!syms.length) return 0;
    let life = 0;
    const avail = {};
    syms.forEach(cols => {
      const pick = cols.find(col => {
        if (avail[col] == null) avail[col] = freeSources(P, col);
        return avail[col] > 0;
      });
      if (pick) avail[pick]--;
      else life += 2;
    });
    return life;
  }

  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      let card = null, life = 0;
      try {
        const nm = asCommander ? (P.cmd && P.cmd.name) : (P.hand || [])[idx];
        card = nm != null && typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null;
        if (card) life = compleatedPaid(P, card);
      } catch (e) { card = null; life = 0; }
      const r = playBase.apply(this, arguments);
      try {
        if (r && life && card && isPW(card)) {
          const pw = (P.bf || []).find(x => x && x.card && low(x.card.name) === low(card.name) && x.loyalty != null);
          P.life -= life;
          if (pw) {
            const cut = Math.round(life);
            pw.loyalty -= cut;
            pw.loy = pw.loyalty;
            log(T('m2.compleated', { n: life, c: nameOf(pw), l: pw.loyalty }), who(P));
          } else log(T('m2.compleated', { n: life, c: card.name, l: 0 }), who(P));
          paint();
        }
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     3 · «CAN'T BLOCK»
     ============================================================ */
  function attachedTo(P, perm) {
    return ((P && P.bf) || []).filter(x => x && x !== perm && x.equipTo === perm.id && x.card);
  }

  function blocksForbidden(x) {
    if (!x || !x.card) return false;
    const t = low(enText(x.card));
    /* el texto de un Aura o un equipo habla de la criatura anexada, no de sí mismo */
    const own = /enchanted creature|equipped creature/.test(t) ? '' : t;
    if (/can't block|can’t block/.test(own)) {
      /* «can't block this turn» (Goblin Locksmith) no es una prohibición
         permanente: se queda fuera */
      if (!/can't block this turn/.test(own)) return true;
    }
    const P = ownerOfPerm(x);
    if (P && attachedTo(P, x).some(a => /can't block|can’t block/.test(low(enText(a.card))))) return true;
    return false;
  }

  function ownerOfPerm(x) {
    try { if (typeof ownerOf === 'function') return ownerOf(x); } catch (e) {}
    if (G.you && (G.you.bf || []).indexOf(x) >= 0) return G.you;
    if (G.ai && (G.ai.bf || []).indexOf(x) >= 0) return G.ai;
    return null;
  }

  /* ============================================================
     4 · «LOSES ALL ABILITIES»
     ============================================================ */
  function losesAll(x) {
    if (!x || !x.card) return false;
    /* el texto de un Aura habla de la criatura anexada: «Enchanted creature
       loses all abilities» no deja sin texto al propio Aura */
    const ownTxt = low(enText(x._noabBase || x.card));
    const ownOnly = /enchanted creature|equipped creature/.test(ownTxt) ? '' : ownTxt;
    if (/loses all abilities/i.test(ownOnly)) return true;
    const P = ownerOfPerm(x);
    if (P && attachedTo(P, x).some(a => /loses all abilities|and its activated abilities can't be activated/i.test(enText(a.card)))) return true;
    return false;
  }

  function stripAbilities(perm, on) {
    if (!perm || !perm.card) return false;
    if (on && !perm._noabBase) {
      perm._noabBase = perm.card;
      perm.card = Object.assign({}, perm.card, { kw: [], oracle: '' });
      perm._noab = true;
      return true;
    }
    if (!on && perm._noab) {
      perm.card = perm._noabBase || perm.card;
      perm._noabBase = null;
      perm._noab = false;
      return true;
    }
    return false;
  }

  /* `hasKw` es un `const` del motor: no se puede envolver. La frase se
     escribe como palabra clave en la carta, que es lo que lee el motor. */
  function syncBlockKw(perm) {
    if (!perm || !perm.card) return 0;
    const kw = (perm.card.kw || []).map(low);
    const has = kw.indexOf("can't block") >= 0;
    const want = blocksForbidden(perm);
    if (want && !has) {
      perm.card = Object.assign({}, perm.card, { kw: (perm.card.kw || []).concat(["can't block"]) });
      perm._blockKw = true;
      return 1;
    }
    if (!want && perm._blockKw) {
      perm.card = Object.assign({}, perm.card, { kw: (perm.card.kw || []).filter(k => low(k) !== "can't block") });
      perm._blockKw = false;
      return 1;
    }
    return 0;
  }

  function updateAbilities(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.forEach(perm => {
      if (!perm || !perm.card) return;
      const timed = perm._noabTurn != null && ((G && G.turnNo) || 0) <= perm._noabTurn;
      if (perm._noabBase) { if (!losesAll(perm) && !timed) { stripAbilities(perm, false); n++; } }
      else if (losesAll(perm)) { stripAbilities(perm, true); n++; }
      n += syncBlockKw(perm);
    });
    return n;
  }

  /* efecto del turno: «target creature loses all abilities …» */
  function turnStrip(P, card) {
    if (!P || !card) return false;
    const t = enText(card);
    if (!/loses all abilities/i.test(t)) return false;
    const pool = typeof bestTargets === 'function' ? bestTargets(P, 'foe') : [];
    const tg = pool && pool[0];
    if (!tg) return false;
    stripAbilities(tg, true);
    tg._noabTurn = ((G && G.turnNo) || 0) + 2;
    paint();
    return true;
  }

  function sweepTurnStrip() {
    [G.you, G.ai].forEach(P => {
      ((P && P.bf) || []).forEach(x => {
        if (x && x._noabTurn != null && ((G && G.turnNo) || 0) > x._noabTurn) {
          x._noabTurn = null;
          stripAbilities(x, false);
        }
      });
    });
  }

  if (typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      try {
        sweepTurnStrip();
        if (G && G.you) updateAbilities(G.you);
        if (G && G.ai) updateAbilities(G.ai);
      } catch (e) {}
      return rbBase.apply(this, arguments);
    };
  }

  /* ============================================================
     5 · «DRAW N, THEN DISCARD M»
     ============================================================ */
  function drawDiscard(P, card, quiet) {
    const t = enText(card);
    const m = t.match(/draws? (a|an|one|two|three|four|five|six|seven|\d+) cards?,?\s*then discards? (a|an|one|two|three|four|five|six|seven|\d+|(?:his or her |their |your )?hand)/i);
    if (!m) return null;
    const n = num(m[1]);
    const whole = /hand/i.test(m[2]);
    const k = whole ? 99 : num(m[2]);
    const toFoe = /each opponent draws|target opponent draws|target player draws|that player draws/i.test(t);
    const toBoth = /each player draws/i.test(t);
    const targets = toBoth ? [G.you, G.ai] : [toFoe ? (P === G.you ? G.ai : G.you) : P];
    targets.forEach(Q => {
      try { if (typeof draw === 'function') draw(Q, n); } catch (e) {}
      for (let i = 0; i < k; i++) {
        try { if (!discardOne(Q)) break; } catch (e) { break; }
      }
    });
    log(T('m2.drawDiscard', { n: n, m: whole ? 'todas' : k }), who(P));
    paint();
    return true;
  }

  /* ============================================================
     6 · «ENTERS WITH N -1/-1 COUNTERS»
     ============================================================ */
  if (typeof instantiate === 'function') {
    const instBase = instantiate;
    instantiate = function (name, token, deck) {
      const perm = instBase.apply(this, arguments);
      try {
        if (!perm || !perm.card) return perm;
        const txt = enText(perm.card);
        const m = txt.match(/enters with (\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten) -1\/-1 counters?/i);
        if (m && typeof addCtr === 'function') addCtr(perm, -num(m[1]));
        /* contadores de palabra clave: «enters with a flying counter» */
        const km = txt.match(/enters with (?:your choice of )?(?:a|an) (flying|deathtouch|trample|reach|menace|first strike|double strike|vigilance|haste|lifelink|hexproof|indestructible) counter/i);
        if (km) {
          const k = low(km[1]);
          const kw = (perm.card.kw || []).map(low);
          if (kw.indexOf(k) < 0) perm.card = Object.assign({}, perm.card, { kw: (perm.card.kw || []).concat([k]) });
        }
      } catch (e) {}
      return perm;
    };
  }

  /* ============================================================
     GANCHO DE HECHIZOS
     ============================================================ */
  if (typeof applySpell === 'function') {
    const aplBase = applySpell;
    applySpell = function (P, card) {
      if (!P || !card) return aplBase.apply(this, arguments);
      try {
        if (turnStrip(P, card)) return true;
        const dd = drawDiscard(P, card, arguments[3]);
        if (dd != null) return dd;
      } catch (e) {}
      return aplBase.apply(this, arguments);
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.MORE2 = {
    version: VERSION, survivalEffect, runSurvival, phyrexianSymbols, compleatedPaid,
    blocksForbidden, losesAll, stripAbilities, updateAbilities, drawDiscard
  };
})();
