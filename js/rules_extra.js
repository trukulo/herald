/* ============================================================
   rules-extra · «Unless pays», copias de hechizo y parpadeo
   ------------------------------------------------------------
   1. «Counter target spell unless its controller pays {N}»
      (Scatter Ray, Quench, Spell Pierce, Convolute, Bring the
      Ending, Crush Dissent, Syncopate, Don't Make a Sound,
      Spell Stutter…). El motor contrarrestaba siempre. Ahora el
      rival paga si puede (se giran sus fuentes) y, si no, el
      hechizo se contrarresta. Spell Stutter suma {1} por Faerie.

   2. Copias de hechizo
      · «When you next cast an instant or sorcery spell this turn,
        copy that spell» (Twinferno, Teach by Example, Cursed
        Recording, Ral, Gadwick's First Duel, Mercurial
        Spelldancer, Pyromancer's Goggles): el siguiente
        instantáneo o conjuro se resuelve dos veces.
      · «Whenever you cast an instant or sorcery spell … copy that
        spell» (Leyline of Resonance, Beamsplitter Mage,
        Jin-Gitaxias): cada instantáneo o conjuro se resuelve dos
        veces mientras el permanente esté en el campo.

   3. «Exile target creature you control, then return it to the
      battlefield» (Personify, Lukka, Justiciar's Portal): la
      criatura sale y vuelve, con sus disparos de entrada.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - La copia usa el mismo objetivo y no se puede elegir otro.
     - «Unless pays» paga siempre que pueda; el jugador no elige.
     - Syncopate usa X = 2 y Whirlwind Denial contrarresta uno.
     - El parpadeo elige la criatura de más fuerza.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-extra 1';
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
  const isSpellCard = c => !!c && /instant|sorcery/i.test(String(c.type || ''));
  const foeOf = P => (P === G.you ? G.ai : G.you);

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'ex.taxPaid': '{p} paga {c} y el hechizo no se contrarresta.',
        'ex.copyNext': 'Copia preparada: el próximo instantáneo o conjuro se resuelve dos veces.',
        'ex.copy': 'Copia de {c}: el hechizo se resuelve otra vez.',
        'ex.blink': 'Parpadeo: {c} sale del campo y vuelve.'
      });
      Object.assign(I18N.en, {
        'ex.taxPaid': '{p} pays {c} and the spell is not countered.',
        'ex.copyNext': 'Copy ready: the next instant or sorcery resolves twice.',
        'ex.copy': 'Copy of {c}: the spell resolves again.',
        'ex.blink': 'Blink: {c} leaves the field and returns.'
      });
      Object.assign(I18N.fr, {
        'ex.taxPaid': '{p} paie {c} et le sort n’est pas contré.',
        'ex.copyNext': 'Copie prête : le prochain éphémère ou rituel se résout deux fois.',
        'ex.copy': 'Copie de {c} : le sort se résout encore.',
        'ex.blink': 'Clignotement : {c} quitte le champ et revient.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · «UNLESS PAYS»
     ============================================================ */
  function taxCost(text, P) {
    const m = String(text || '').match(
      /unless its controller pays \{(\d+|x)\}(?: plus an additional \{(\d+)\} for each ([a-z]+) you control)?/i);
    if (!m) return null;
    let n = /x/i.test(m[1]) ? 2 : +m[1];
    if (m[2]) {
      const sub = low(m[3]);
      n += (+m[2]) * ((P && P.bf) || []).filter(x => x && x.card && low(x.card.type).indexOf(sub) >= 0).length;
    }
    return n;
  }

  function counterTax(P, card) {
    const t = enText(card);
    if (!/counter target [^.]*spell unless/i.test(t)) return null;
    const n = taxCost(t, P);
    if (!n) return null;
    const foe = foeOf(P);
    let cost = null;
    try { cost = typeof costOf === 'function' ? costOf({ mana: '{' + n + '}' }) : null; } catch (e) { cost = null; }
    if (!cost) return null;
    let can = false;
    try { can = typeof canPay === 'function' ? !!canPay(foe, cost, 0) : false; } catch (e) { can = false; }
    if (!can) return null;                       /* no paga: el motor contrarresta */
    try { if (typeof payMana === 'function') payMana(foe, cost, 0); } catch (e) {}
    log(T('ex.taxPaid', { p: foe.name, c: '{' + n + '}' }), who(foe));
    paint();
    return true;                                 /* pagó: el hechizo no se contrarresta */
  }

  /* ============================================================
     2 · COPIAS
     ============================================================ */
  function copyStatic(P) {
    return ((P && P.bf) || []).some(x => x && x.card &&
      /whenever you cast an? (?:artifact, )?(?:instant or sorcery|instant, or sorcery) spell[^.]*copy that spell/i.test(enText(x.card)));
  }

  function copyOnce(P) {
    return ((P && P.bf) || []).some(x => x && x.card &&
      /copy that spell/i.test(enText(x.card)) && /triggers only once each turn/i.test(enText(x.card)));
  }

  function copyNext(P, card) {
    if (!P || !card) return false;
    if (!/when you next cast an instant or sorcery spell this turn, copy that spell/i.test(enText(card))) return false;
    P._copyNext = (G && G.turnNo) || 0;
    log(T('ex.copyNext'), who(P));
    return true;
  }

  /* ============================================================
     3 · PARPADEO
     ============================================================ */
  function blink(P, card) {
    const t = enText(card);
    if (!/exile target creature you control,? then return (?:it|that card) to the battlefield/i.test(t)) return false;
    const pool = ((P && P.bf) || []).filter(isCrea);
    if (!pool.length) return false;
    const tg = pool.sort((a, b) => {
      try { return (typeof pwOf === 'function' ? pwOf(b) : 0) - (typeof pwOf === 'function' ? pwOf(a) : 0); }
      catch (e) { return 0; }
    })[0];
    if (!tg) return false;
    P.bf = P.bf.filter(x => x !== tg);
    P.bf.forEach(y => { if (y.equipTo === tg.id) y.equipTo = null; });
    const pm = (typeof instantiate === 'function')
      ? instantiate(tg.name, false, P.deck)
      : Object.assign({}, tg, { id: Math.random(), dmg: 0, tapped: false });
    pm.summoning = false;
    P.bf.push(pm);
    log(T('ex.blink', { c: nameOf(pm) }), who(P));
    try { if (typeof applyTrigger === 'function') applyTrigger(P, pm, 'etb'); } catch (e) {}
    paint();
    return true;
  }

  /* ============================================================
     GANCHO
     ============================================================ */
  if (typeof applySpell === 'function') {
    const aplBase = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      if (!P || !card) return aplBase.apply(this, arguments);
      try {
        if (copyNext(P, card)) return true;
        const tax = counterTax(P, card);
        if (tax != null) return tax;
        if (blink(P, card)) return true;
      } catch (e) {}
      if (!isSpellCard(card)) return aplBase.apply(this, arguments);
      let copies = 0;
      try {
        if (P._copyNext === ((G && G.turnNo) || 0)) { copies++; P._copyNext = null; }
        if (copyStatic(P)) {
          if (copyOnce(P)) {
            if (P._copyOnceTurn !== ((G && G.turnNo) || 0)) { copies++; P._copyOnceTurn = (G && G.turnNo) || 0; }
          } else copies++;
        }
      } catch (e) {}
      const r = aplBase.apply(this, arguments);
      for (let i = 0; i < copies; i++) {
        try {
          log(T('ex.copy', { c: nameOf(card) }), who(P));
          aplBase.call(this, P, card, srcName, quiet, arguments[4]);
        } catch (e) {}
      }
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.EXTRA = { version: VERSION, taxCost, counterTax, copyStatic, copyOnce, copyNext, blink };
})();
