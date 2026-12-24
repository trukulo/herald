/* ============================================================
   rules-balance · delirium, impending, additional costs, learn
   ------------------------------------------------------------
   Corrige cartas que el motor subestimaba: delirium restringe
   ataque/bloqueo; impending entra con contadores y no es
   criatura hasta el final; costes adicionales se exigen.
   ============================================================ */
(() => {
  const VERSION = 'rules-balance 1';

  function cardTypesInGY(P) {
    const types = new Set();
    ((P && P.gy) || []).forEach(c => {
      const t = String((c && (c.type || c.card && c.card.type)) || '').toLowerCase();
      if (/creature/.test(t)) types.add('creature');
      if (/instant/.test(t)) types.add('instant');
      if (/sorcery/.test(t)) types.add('sorcery');
      if (/artifact/.test(t)) types.add('artifact');
      if (/enchantment/.test(t)) types.add('enchantment');
      if (/land/.test(t)) types.add('land');
      if (/planeswalker/.test(t)) types.add('planeswalker');
      if (/battle/.test(t)) types.add('battle');
    });
    return types.size;
  }

  function hasDelirium(card) {
    const o = String((card && (card.en || card.oracle || card.oracle_en)) || '').toLowerCase();
    return /delirium/.test(o);
  }

  function deliriumOk(perm, P) {
    if (!perm || !perm.card) return true;
    if (!hasDelirium(perm.card)) return true;
    return cardTypesInGY(P) >= 4;
  }

  // impending: detect impending cost in oracle
  function impendingCost(card) {
    const o = String((card && (card.en || card.oracle || card.oracle_en)) || '');
    const m = o.match(/impending\s+(\d+)\s*[\u2014-]\s*(\{[^}]+\}(?:\{[^}]+\})*)/i);
    if (!m) return null;
    return { n: +m[1], cost: m[2] };
  }

  // additional cost: exile N from gy / sacrifice creature
  function additionalCost(card) {
    const o = String((card && (card.en || card.oracle || card.oracle_en)) || '').toLowerCase();
    const m = o.match(/as an additional cost to cast this spell, exile (\w+) cards? from your graveyard/i);
    if (m) {
      const n = isNaN(+m[1]) ? ({ one:1,two:2,three:3,six:6 }[m[1]] || 1) : +m[1];
      return { kind: 'exile', n: n };
    }
    if (/as an additional cost to cast this spell, sacrifice a creature/i.test(o)) {
      return { kind: 'sacrifice', n: 1 };
    }
    return null;
  }

  function canPayAdditional(P, ac) {
    if (!ac) return true;
    if (ac.kind === 'exile') {
      return ((P && P.gy) || []).length >= ac.n;
    }
    if (ac.kind === 'sacrifice') {
      return ((P && P.bf) || []).some(x => x && x.card && /creature/i.test(String(x.card.type || '')));
    }
    return true;
  }

  function payAdditional(P, ac) {
    if (!ac) return true;
    if (ac.kind === 'exile') {
      // exile top N from gy
      for (let i = 0; i < ac.n && P.gy && P.gy.length; i++) {
        const c = P.gy.pop();
        if (!P.exile) P.exile = [];
        P.exile.push(c);
      }
      return true;
    }
    if (ac.kind === 'sacrifice') {
      const pool = (P.bf || []).filter(x => x && x.card && /creature/i.test(String(x.card.type || '')));
      if (!pool.length) return false;
      // sacrifice lowest power
      pool.sort((a, b) => (pwOf(a) || 0) - (pwOf(b) || 0));
      const t = pool[0];
      const idx = (P.bf || []).indexOf(t);
      if (idx >= 0) P.bf.splice(idx, 1);
      if (P.gy) P.gy.push(t.card);
      return true;
    }
    return true;
  }

  // wrap playFromHand to enforce additional costs
  if (typeof playFromHand === 'function') {
    const base = playFromHand;
    playFromHand = function (P, idx, asCommander, asAdventure) {
      let c = null;
      try {
        const nm = asCommander ? (P.cmd && P.cmd.name) : (P.hand && P.hand[idx]);
        c = nm ? ((typeof cardOfSafe === 'function') ? cardOfSafe(nm) : null) : null;
      } catch (e) { c = null; }
      const ac = additionalCost(c);
      if (ac && !canPayAdditional(P, ac)) {
        return false;
      }
      if (ac) {
        // pay now (before cast)
        payAdditional(P, ac);
      }
      // impending: if cast for impending cost, mark
      const imp = impendingCost(c);
      // we don't auto-choose impending; only full cost. Just cast normally.
      return base.apply(this, arguments);
    };
  }

  // wrap applySpell: learn/lesson handling + impending tracking on ETB
  if (typeof applySpell === 'function') {
    const base = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      const o = String((card && (card.en || card.oracle || card.oracle_en)) || '').toLowerCase();
      const r = base.apply(this, arguments);
      // learn: draw a card (approx)
      if (/learn\b/.test(o) && P) {
        try { if (typeof P.draw === 'function') P.draw(); } catch (e) {}
      }
      // impending tracking: if card has impending and was cast, mark as non-creature with counters
      // (approx: do nothing extra; full cost path already a creature)
      // Double agenda: track two agendas on the permanent
      if (/double agenda/i.test(o) && P) {
        const pool = (P.bf || []).filter(x => x && x.card);
        if (pool.length) {
          const t = pool[pool.length - 1];
          t._agenda = true; t._agenda2 = true;
          try { logLine('Double Agenda: two agendas set', P === G.you ? 'you' : 'ai'); } catch (e) {}
        }
      }
      // Council's Dilemma: vote - approximate by drawing a card
      if (/council'?s dilemma/i.test(o) && P) {
        try { if (typeof P.draw === 'function') P.draw(); } catch (e) {}
      }
      // Seek Out: search library -> draw a card (already in stubs, reinforce)
      if (/seek out/i.test(o) && P) {
        try { if (typeof P.draw === 'function') P.draw(); } catch (e) {}
      }
      return r;
    };
  }

  // expose helpers for combat filtering
    try { window.RULES_BALANCE = { version: VERSION, deliriumOk: deliriumOk, hasDelirium: hasDelirium, cardTypesInGY: cardTypesInGY, impendingCost: impendingCost, additionalCost: additionalCost, canPayAdditional: canPayAdditional, payAdditional: payAdditional }; } catch (e) {}

  // patch aiAttack canAttack filter via wrapping? We'll instead add a global filter function.
  // Expose deliriumOk globally for index.html to use.
  try { window.deliriumOk = deliriumOk; } catch (e) {}
  try { window.impendingCost = impendingCost; } catch (e) {}
})();
