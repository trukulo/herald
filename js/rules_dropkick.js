/* ============================================================
   rules-dropkick · Dropkick Bomber (FDN)
   ------------------------------------------------------------
   La carta no hacía nada de lo suyo:

     1. «Other Goblins you control get +1/+1» — `bonusOf` solo lee
        antemas que dicen «creatures»; con un subtipo («Goblins»,
        «Elves»…) no daba el bono.
     2. «{R}: Until end of turn, another target Goblin you control
        gains flying and "When this creature deals combat damage,
        sacrifice it."» — el efecto no hacía nada y el disparo del
        daño de combate busca otro texto («… to a player»).

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - Solo se sacrifica si el daño de combate llega al jugador.
       Un Trasgo que solo mata al bloqueador se queda.
     - «Until end of turn» usa `tempKw`: el volar se va al cerrar el
       turno y la marca caduca con el número de turno.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-dropkick 2';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));
  const powOfX = x => (typeof pwOf === 'function' ? pwOf(x) : (Number(x && x.pow) || 0) + (Number(x && x.a) || 0));
  /* el selector del motor vive en `window.RULES.picker`, no en este ámbito */
  const pk = () => (window.RULES && typeof window.RULES.picker === 'function') ? window.RULES.picker
    : (typeof picker === 'function' ? picker : null);
  const canAsk = P => P === G.you && !!pk() &&
    !(typeof autoPilot === 'function' && autoPilot());

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rdk.pick': 'Elige el Trasgo que gana volar',
        'rdk.pickSub': 'Se sacrifica cuando haga daño de combate.',
        'rdk.sacDmg': '{c} hace daño de combate y se sacrifica.',
        'rdk.grant': '{c} gana volar hasta el final del turno.'
      });
      Object.assign(I18N.en, {
        'rdk.pick': 'Choose the Goblin that gains flying',
        'rdk.pickSub': 'It is sacrificed when it deals combat damage.',
        'rdk.sacDmg': '{c} deals combat damage and is sacrificed.',
        'rdk.grant': '{c} gains flying until end of turn.'
      });
      Object.assign(I18N.fr, {
        'rdk.pick': 'Choisissez le Gobelin qui gagne le vol',
        'rdk.pickSub': 'Il est sacrifié quand il inflige des dégâts de combat.',
        'rdk.sacDmg': '{c} inflige des dégâts de combat et est sacrifié.',
        'rdk.grant': '{c} gagne le vol jusqu’à la fin du tour.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · ANTEMA DE SUBTIPO: «Other Goblins you control get +N/+N»
     ============================================================ */
  function subtypeAnthem(text) {
    const t = String(text || '');
    const m = t.match(/(\bother |\banother )?([a-z]+)s you control gets? \+(\d+)\/\+(\d+)/i);
    if (!m) return null;
    const sub = low(m[2]);
    if (sub === 'creature' || sub === 'permanent' || sub === 'token') return null;
    const tail = t.slice(m.index + m[0].length, m.index + m[0].length + 30);
    if (/^[^.]*until end of turn/i.test(tail)) return null;   /* pump, no estática */
    return { subtype: sub, other: !!m[1], p: +m[3], t: +m[4] };
  }

  if (typeof bonusOf === 'function') {
    const bonusBase = bonusOf;
    bonusOf = function (x, kind) {
      const r = bonusBase.apply(this, arguments) || 0;
      try {
        const P = typeof ownerOf === 'function' ? ownerOf(x) : null;
        if (!P || !x || !x.card || !isCrea(x)) return r;
        let add = 0;
        (P.bf || []).forEach(src => {
          if (!src || !src.card) return;
          const spec = subtypeAnthem(enText(src.card));
          if (!spec) return;
          if (spec.other && src === x) return;
          if (low(x.card.type).indexOf(spec.subtype) < 0) return;
          add += kind === 'p' ? spec.p : spec.t;
        });
        return r + add;
      } catch (e) { return r; }
    };
  }

  /* ============================================================
     2 · «… gains flying and “When this creature deals combat
     damage, sacrifice it.”»
     ============================================================ */
  function flyingSacSpec(text) {
    /* anclado al principio: así no salta al lanzar la carta (su texto
       completo lleva la habilidad dentro y regalaba el volar) */
    const m = String(text || '').trim().match(
      /^until end of turn,\s*(?:another |other )?target ([a-z]+) you control gains? flying and ["']when this creature deals combat damage, sacrifice it\.?["']?/i);
    return m ? { subtype: low(m[1]) } : null;
  }

  /* otros permanentes del subtipo, el de más potencia primero */
  function candidates(P, src, subtype) {
    return (P.bf || []).filter(x => x && x !== src && x.card && isCrea(x) &&
      low(x.card.type).indexOf(subtype) >= 0)
      .sort((a, b) => powOfX(b) - powOfX(a));
  }

  function grant(P, perm) {
    if (!perm || !perm.card) return false;
    if ((perm.card.kw || []).map(low).indexOf('flying') < 0) {
      perm.card = Object.assign({}, perm.card, { kw: (perm.card.kw || []).concat(['flying']) });
      perm.tempKw = (perm.tempKw || []).concat(['flying']);
    }
    perm._sacOnDmgTurn = (G && G.turnNo) || 0;
    log(T('rdk.grant', { c: nameOf(perm) }), who(P));
    try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
    return true;
  }

  function grantTo(P, src, subtype, quiet) {
    const pool = candidates(P, src, subtype);
    if (!pool.length) return false;
    if (!quiet && canAsk(P)) {
      pk()(T('rdk.pick'), T('rdk.pickSub'),
        pool.map(x => ({
          label: `${nameOf(x)} · ${powOfX(x)}/${(typeof thOf === 'function' ? thOf(x) : x.tou) || 0}`,
          tip: nameOf(x),
          img: (typeof cardImg === 'function' ? cardImg(x.card) : '')
        })),
        i => { if (pool[i]) grant(P, pool[i]); });
    } else grant(P, pool[0]);
    return true;
  }

  if (typeof applySpell === 'function') {
    const aplBase = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      if (!P || !card) return aplBase.apply(this, arguments);
      /* `card.oracle` es el efecto de la habilidad al activarla y el texto
         completo al lanzar la carta: solo interesa el primero */
      const spec = flyingSacSpec(String(card.oracle || ''));
      if (!spec) return aplBase.apply(this, arguments);
      const src = (P.bf || []).find(x => x && x.card && low(x.card.name) === low(card.name)) || null;
      grantTo(P, src, spec.subtype, quiet);
      return true;
    };
  }

  /* ============================================================
     3 · EL DISPARO: al hacer daño de combate al jugador
     ============================================================ */
  function sacrificePerm(P, perm) {
    try {
      if (window.RULES && typeof window.RULES.sacrifice === 'function') return window.RULES.sacrifice(P, perm);
    } catch (e) {}
    if (!P || (P.bf || []).indexOf(perm) < 0) return false;
    P.bf = P.bf.filter(y => y !== perm);
    P.bf.forEach(y => { if (y.equipTo === perm.id) y.equipTo = null; });
    if (!perm.token && P.gy) P.gy.push(perm.name);
    try { if (!G.over && typeof diesTrigger === 'function') diesTrigger(P, perm); } catch (e) {}
    return true;
  }

  if (typeof combatDamageTriggers === 'function') {
    const cdtBase = combatDamageTriggers;
    combatDamageTriggers = function (P, attackers, connected) {
      const out = cdtBase.apply(this, arguments);
      try {
        (attackers || []).forEach(a => {
          if (!a || !a.card || a._sacOnDmgTurn == null) return;
          if (!connected || !connected.has(a.id)) return;
          if (a._sacOnDmgTurn !== ((G && G.turnNo) || 0)) { a._sacOnDmgTurn = null; return; }
          a._sacOnDmgTurn = null;
          log(T('rdk.sacDmg', { c: nameOf(a) }), who(P));
          sacrificePerm(P, a);
        });
      } catch (e) {}
      return out;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.DROPKICK = { version: VERSION, subtypeAnthem, flyingSacSpec, candidates };
})();
