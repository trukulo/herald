/* ============================================================
   rules-dilemma · Face a Dilemma (STX/TRK)
   ------------------------------------------------------------
   Cuando lanzas un hechizo modal (choose one/two), se dispara
   «whenever you face a dilemma» una vez por permanente y turno.
   ============================================================ */
(() => {
  const VERSION = 'rules-dilemma 1';

  function isModal(o) {
    return /choose (?:one|two|three)(?: —| - )/i.test(String(o || ''));
  }

  function faceDilemma(P) {
    if (!P || typeof G === 'undefined' || G._facingDilemma) return;
    G._facingDilemma = true;
    try {
      if (typeof findTriggers !== 'function') return;
      const list = findTriggers(P, /^whenever you face a dilemma/i);
      list.forEach(([y, s]) => {
        if (y._dilemmaTurn === (G.turnNo || 0)) return;
        y._dilemmaTurn = G.turnNo || 0;
        try {
          const eff = (typeof effectText === 'function') ? effectText(s) : s;
          if (typeof applySpell === 'function') applySpell(P, Object.assign({}, y.card, { oracle: eff }), (y.card && y.card.name) || '', true);
        } catch (e) {}
      });
    } finally {
      G._facingDilemma = false;
    }
  }

  if (typeof applySpell === 'function') {
    const base = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      const o = String((card && (card.en || card.oracle || card.oracle_en)) || '');
      const modal = isModal(o);
      const r = base.apply(this, arguments);
      if (modal && P && !G._facingDilemma) {
        try { faceDilemma(P); } catch (e) {}
      }
      return r;
    };
  }

  try { window.RULES_DILEMMA = { version: VERSION, isModal: isModal }; } catch (e) {}
})();
