/* ============================================================
   rules-phyrexian · «Corrupted» (ONE, 18 cartas)
   ------------------------------------------------------------
   «Corrupted — … as long as an opponent has three or more poison
   counters …». El motor leía la frase como si la condición fuera
   siempre cierta: Vivisection Evangelist destruía al entrar sin
   veneno, y Anoint with Affliction, Bring the Ending… tampoco
   miraban el marcador. Esta capa:

     · Lee la condición: el rival del controlador tiene 3 o más
       contadores de veneno (`PHYREXIAN.corrupted`).
     · Si no se cumple, quita la frase «Corrupted — …» antes de
       resolver el hechizo o el disparo (nada de efectos gratis).
     · Si se cumple, la deja y añade lo que el motor no hacía:
       Anoint with Affliction destierra cualquier criatura, Feed the
       Infection quita 3 vidas, Incisor Glider da +1/+1 a tu equipo,
       Phyrexian Atlas quita 1 vida al girarse, Goliath Hatchery roba
       por el tóxico de una criatura y Skrelv's Hive hace su ficha.
     · Palabras clave condicionadas: Apostle of Invasion (dañar
       dos veces), Bonepicker Skirge (toque mortal y vínculo vital),
       Skrelv's Hive (vínculo vital a tus criaturas con tóxico) y
       Zealot's Conviction (dañar primero al encantado).

   Ahora también:
     · Bring the Ending: con Corrupted contrarresta sin el «unless
       pays»; sin veneno, el rival paga como cualquier «unless».
     · Viral Spawning: su flashback solo se ofrece con Corrupted
       (`rules_more.js` marca ese caso y `rules_phyrexian` da la
       condición a través de `PHYREXIAN.corrupted`).
     · Las cuatro habilidades activadas con veneno viven en
       `js/rules_poison.js` (insignia «☣»).
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-phyrexian 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = c => String((c && (c.oracle || c.en || c.text)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const other = P => (P && P === G.you ? G.ai : G.you);
  const poisonOf = P => (P && Number(P.poison)) || 0;
  const corrupted = P => poisonOf(other(P)) >= 3;

  window.PHYREXIAN = { version: VERSION, corrupted, poisonOf };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'phx.corrupted': 'Corrupted: el rival tiene {n} contadores de veneno.',
        'phx.exile': '{c} destierra a {t}.',
        'phx.drain': 'Corrupted: {p} pierde {n} vidas.',
        'phx.atlas': 'Phyrexian Atlas se gira: {p} pierde 1 vida.',
        'phx.hatchery': 'Goliath Hatchery roba {n} carta(s) por el tóxico de {c}.',
        'phx.hive': 'Skrelv’s Hive: pierdes 1 vida y creas una ficha Mite con tóxico 1.',
        'phx.counter': 'Corrupted: Bring the Ending contrarresta el hechizo sin el pago de {2}.'
      });
      Object.assign(I18N.en, {
        'phx.corrupted': 'Corrupted: the opponent has {n} poison counters.',
        'phx.exile': '{c} exiles {t}.',
        'phx.drain': 'Corrupted: {p} loses {n} life.',
        'phx.atlas': 'Phyrexian Atlas becomes tapped: {p} loses 1 life.',
        'phx.hatchery': 'Goliath Hatchery draws {n} card(s) for the toxic of {c}.',
        'phx.hive': 'Skrelv’s Hive: you lose 1 life and create a Mite token with toxic 1.',
        'phx.counter': 'Corrupted: Bring the Ending counters the spell without the {2} payment.'
      });
      Object.assign(I18N.fr, {
        'phx.corrupted': 'Corrupted : l’adversaire a {n} marqueurs de poison.',
        'phx.exile': '{c} exile {t}.',
        'phx.drain': 'Corrupted : {p} perd {n} points de vie.',
        'phx.atlas': 'Phyrexian Atlas s’engage : {p} perd 1 point de vie.',
        'phx.hatchery': 'Goliath Hatchery pioche {n} carte(s) pour le toxique de {c}.',
        'phx.hive': 'Skrelv’s Hive : vous perdez 1 point de vie et créez un jeton Mite avec toxique 1.',
        'phx.counter': 'Corrupted : Bring the Ending contre le sort sans le paiement de {2}.'
      });
    }
  } catch (e) {}

  /* ---------- frases ---------- */
  const hasCorr = o => /\bcorrupted\b/i.test(o);
  /* quita «Corrupted — …» hasta el punto o el salto de línea */
  const stripCorr = o => String(o || '').replace(/corrupted\s*[—–-][^.\n]*(?:\.|\n|$)/gi, ' ').replace(/\s+/g, ' ').trim();
  const toxicOf = c => {
    const m = low(txtOf(c)).match(/toxic (\d+)/);
    return m ? +m[1] : (/\btoxic\b/.test(low(txtOf(c))) ? 1 : 0);
  };
  const cmcOf = c => Number(c && c.cmc) || 0;

  /* ---------- destierro ---------- */
  function exilePerm(P, perm) {
    if (!P || !perm || !perm.card) return false;
    const i = P.bf.indexOf(perm);
    if (i < 0) return false;
    P.bf.splice(i, 1);
    try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
    const nm = perm.card.name || nameOf(perm);
    if (nm) { P.exile = P.exile || []; P.exile.push(nm); }
    return true;
  }

  /* ---------- hechizos y disparos ---------- */
  const baseSpell = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    P = P || G.you;
    let c = card;
    let o = c ? String(c.oracle || '') : '';
    const nm = low((c && c.name) || srcName || '');
    const ok = corrupted(P);
    const foe = other(P);

    /* Bring the Ending: con Corrupted se contrarresta sin el «unless pays»;
       se quita esa frase para que `rules_extra` no cobre el impuesto. */
    if (/bring the ending/.test(nm) && ok) {
      const plain = Object.assign({}, c, {
        oracle: o.replace(/counter target spell unless its controller pays \{\d+\}\./i, 'Counter target spell.')
      });
      log(T('phx.counter'), who(P));
      return baseSpell.call(this, P, plain, srcName, quiet);
    }

    /* Anoint with Affliction: destierra una criatura de coste 3 o menos;
       con Corrupted, cualquiera. Se resuelve aquí y no en `applySpell`,
       que no tiene rama de destierro con condición. */
    if (/anoint with affliction/.test(nm) || /exile target creature if it has mana value 3 or less/i.test(o)) {
      const pool = (foe.bf || []).filter(isCrea);
      const pick = ok ? pool.slice().sort((a, b) => cmcOf(b.card) - cmcOf(a.card))[0]
        : pool.filter(x => cmcOf(x.card) <= 3)[0];
      if (pick && exilePerm(foe, pick)) {
        log(T('phx.exile', { c: srcName || nameOf(c), t: nameOf(pick) }), who(P));
        paint();
        return true;
      }
      return false;
    }

    /* Feed the Infection: «Each opponent who has three or more poison
       counters loses 3 life» no casa con «each opponent loses N life». */
    if (/feed the infection/.test(nm)) {
      const r = baseSpell.apply(this, arguments);
      if (ok) { foe.life -= 3; log(T('phx.drain', { p: foe.name || '', n: 3 }), who(P)); }
      paint();
      return r || ok;
    }

    if (o && hasCorr(o)) {
      if (!ok) {
        /* condición falsa: fuera la frase entera */
        const rest = stripCorr(o);
        if (!rest) return false;
        c = Object.assign({}, c, { oracle: rest });
        o = rest;
      } else {
        /* «sacrifice … unless an opponent has three or more poison counters»:
           con Corrupted ya no se sacrifica nada. */
        if (/sacrifice a creature unless an opponent has three or more poison counters/i.test(o)) return false;
        /* Incisor Glider: +1/+1 a todas tus criaturas hasta el final del turno */
        if (/creatures you control get \+1\/\+1 until end of turn/i.test(o)) {
          (P.bf || []).filter(isCrea).forEach(x => { x.a = (x.a || 0) + 1; x.b = (x.b || 0) + 1; });
          log(T('game.pump', { c: srcName || '', t: '—', a: 1, b: 1 }), who(P));
          paint();
          return true;
        }
      }
    }
    return baseSpell.call(this, P, c, srcName, quiet);
  };

  /* ---------- coste: Distorted Curiosity ---------- */
  if (typeof costOf === 'function') {
    const baseCost = costOf;
    costOf = function (card) {
      let n = baseCost.apply(this, arguments);
      try {
        const o = txtOf(card);
        if (hasCorr(o) && /costs \{2\} less to cast/i.test(o)) {
          const owner = (G.you && G.you.hand && Array.isArray(G.you.hand) && G.you.hand.indexOf(card.name) >= 0) ? G.you : G.ai;
          if (corrupted(owner)) n.generic = Math.max(0, (n.generic || 0) - 2);
        }
      } catch (e) {}
      return n;
    };
  }

  /* ---------- palabras clave condicionadas ---------- */
  const addKw = (perm, k) => {
    const card = perm && perm.card;
    if (!card || !k) return;
    if (!Array.isArray(card.__kw0)) card.__kw0 = (card.kw || []).slice();
    if (card.kw.indexOf(k) < 0) card.kw.push(k);
  };
  const resetKw = perm => {
    const card = perm && perm.card;
    if (!card || !Array.isArray(card.__kw0)) return;
    card.kw = card.__kw0.slice();
  };

  function syncKeywords() {
    [G.you, G.ai].forEach(P => {
      if (!P || !P.bf) return;
      const ok = corrupted(P);
      (P.bf || []).forEach(perm => {
        if (!perm || !perm.card) return;
        const o = txtOf(perm.card);
        if (!hasCorr(o)) return;
        resetKw(perm);
        if (!ok) return;
        if (/corrupted[^.]*double strike/i.test(o)) addKw(perm, 'double strike');
        if (/corrupted[^.]*deathtouch and lifelink/i.test(o)) { addKw(perm, 'deathtouch'); addKw(perm, 'lifelink'); }
        /* Skrelv's Hive: tus criaturas con tóxico tienen vínculo vital */
        if (/corrupted[^.]*creatures you control with toxic have lifelink/i.test(o)) {
          (P.bf || []).forEach(x => { if (isCrea(x) && toxicOf(x.card) > 0) addKw(x, 'lifelink'); });
        }
        /* Zealot's Conviction: el encantado gana dañar primero */
        if (/corrupted[^.]*enchanted creature gets an additional \+1\/\+0 and has first strike/i.test(o)) {
          (P.bf || []).forEach(x => {
            if (!isCrea(x) || !x.id) return;
            (P.bf || []).forEach(src => {
              if (src && src.card && src.attachTo === x.id && /zealot's conviction/i.test(txtOf(src.card))) addKw(x, 'first strike');
            });
          });
        }
      });
    });
  }
  window.PHYREXIAN.syncKeywords = syncKeywords;

  /* ---------- Phyrexian Atlas: «becomes tapped» ---------- */
  function atlasCheck() {
    [G.you, G.ai].forEach(P => {
      if (!P || !P.bf) return;
      (P.bf || []).forEach(perm => {
        if (!perm || !perm.card) return;
        const o = low(txtOf(perm.card));
        if (!o || !/phyrexian atlas|whenever this artifact becomes tapped/i.test(o)) return;
        const was = !!perm.__atlasTap;
        perm.__atlasTap = !!perm.tapped;
        if (perm.tapped && !was && /each opponent who has three or more poison counters loses 1 life/i.test(o)) {
          const foe = other(P);
          if (foe && poisonOf(foe) >= 3) { foe.life -= 1; log(T('phx.atlas', { p: foe.name || '' }), who(P)); }
        }
      });
    });
  }

  /* ---------- mantenimiento: Goliath Hatchery y Skrelv's Hive ---------- */
  function upkeepPhyrexian(P) {
    if (!P || !P.bf) return;
    const ok = corrupted(P);
    (P.bf || []).slice().forEach(perm => {
      if (!perm || !perm.card) return;
      const o = low(txtOf(perm.card));
      if (!o) return;
      if (ok && /goliath hatchery|draw cards equal to its total toxic value/i.test(o)) {
        const best = (P.bf || []).filter(isCrea).sort((a, b) => toxicOf(b.card) - toxicOf(a.card))[0];
        const n = best ? toxicOf(best.card) : 0;
        if (n > 0) {
          for (let i = 0; i < n && (P.lib || []).length; i++) { const nm = P.lib.shift(); if (nm != null) P.hand.push(nm); }
          log(T('phx.hatchery', { n, c: nameOf(best) }), who(P));
        }
      }
      if (/skrelv's hive/i.test(o) && /create a 1\/1 colorless phyrexian mite/i.test(o)) {
        P.life -= 1;
        log(T('phx.hive'), who(P));
        try {
          baseSpell(P, { name: 'Skrelv’s Hive', oracle: 'Create a 1/1 colorless Phyrexian Mite artifact creature token with toxic 1 and "This token can\'t block."' }, 'Skrelv’s Hive', true);
        } catch (e) {}
      }
    });
  }

  /* ---------- ganchos ---------- */
  if (typeof renderBoard === 'function') {
    const baseRender = renderBoard;
    renderBoard = function () {
      try { syncKeywords(); atlasCheck(); } catch (e) {}
      return baseRender.apply(this, arguments);
    };
  }

  if (typeof window.upkeepTriggers === 'function' && !window.upkeepTriggers._phx) {
    const baseUp = window.upkeepTriggers;
    const wrapped = function (P) {
      const r = baseUp.apply(this, arguments);
      try { upkeepPhyrexian(P); paint(); } catch (e) {}
      return r;
    };
    wrapped._phx = true;
    window.upkeepTriggers = wrapped;
  }

  if (typeof resolveCombat === 'function') {
    const baseCombat = resolveCombat;
    resolveCombat = function () {
      try { syncKeywords(); } catch (e) {}
      return baseCombat.apply(this, arguments);
    };
  }

  window.RULES_PHYREXIAN = { version: VERSION, corrupted, syncKeywords, upkeep: upkeepPhyrexian };
})();
