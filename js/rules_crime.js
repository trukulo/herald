/* ============================================================
   rules-crime · Commit a crime (OTJ)
   ------------------------------------------------------------
   Un crimen se comete al apuntar a un oponente, a algo que
   controla o a su cementerio. Dispara «whenever you commit a
   crime» (una vez por permanente y turno).
   ============================================================ */
(() => {
  const VERSION = 'rules-crime 1';

  function isCrimeText(o) {
    const t = String(o || '').toLowerCase();
    return /target (?:an? )?opponent|\ban opponent controls\b|opponent'?s (?:graveyard|hand|library)|each opponent/i.test(t);
  }

  function commitCrime(P) {
    if (!P || typeof G === 'undefined' || G._committingCrime) return;
    G._committingCrime = true;
    try {
      if (typeof findTriggers !== 'function') return;
      const list = findTriggers(P, /^whenever you commit a crime/i);
      list.forEach(([y, s]) => {
        if (y._crimeTurn === (G.turnNo || 0)) return;
        y._crimeTurn = G.turnNo || 0;
        try {
          const eff = (typeof effectText === 'function') ? effectText(s) : s;
          if (typeof applySpell === 'function') applySpell(P, Object.assign({}, y.card, { oracle: eff }), (y.card && y.card.name) || '', true);
        } catch (e) {}
      });
    } finally {
      G._committingCrime = false;
    }
  }

  if (typeof applySpell === 'function') {
    const base = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      const o = String((card && (card.en || card.oracle || card.oracle_en)) || '');
      const crime = isCrimeText(o);
      const r = base.apply(this, arguments);
      if (crime && P && !G._committingCrime) {
        try { commitCrime(P); } catch (e) {}
      }
      return r;
    };
  }

  try { window.RULES_CRIME = { version: VERSION, isCrimeText: isCrimeText }; } catch (e) {}
})();
