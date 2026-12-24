/* ============================================================
   rules-ring · The Ring tempts you (LTR)
   ------------------------------------------------------------
   Aproximacion: al ser tentado, sube el nivel del Anillo y se
   elige un portador; se le otorga +1/+1 y menace.
   ============================================================ */
(() => {
  const VERSION = 'rules-ring 1';

  function tempt(P) {
    if (!P) return;
    G._ringLevel = (G._ringLevel || 0) + 1;
    const lvl = G._ringLevel;
    // choose bearer: highest power creature you control
    const pool = ((P.bf || []).filter(x => x && x.card && /creature/i.test(String(x.card.type || ''))));
    if (!pool.length) return;
    pool.sort((a, b) => ((b.pow || 0) + (b.ctr || 0)) - ((a.pow || 0) + (a.ctr || 0)));
    const bearer = pool[0];
    bearer._ringBearer = true;
    bearer._ringLevel = lvl;
    try { bearer.pow = (bearer.pow || 0) + 1; bearer.tou = (bearer.tou || 0) + 1; } catch (e) {}
    if (!bearer.card) bearer.card = {};
    if (!bearer.card.kw) bearer.card.kw = [];
    if (bearer.card.kw.indexOf('menace') === -1) bearer.card.kw.push('menace');
    try { logLine('The Ring tempts you (lvl ' + lvl + ')', P === G.you ? 'you' : 'ai'); } catch (e) {}
  }

  // wrap applySpell: detect "the Ring tempts you"
  if (typeof applySpell === 'function') {
    const base = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      const o = String((card && (card.en || card.oracle || card.oracle_en)) || '');
      const r = base.apply(this, arguments);
      if (/the ring tempts you/i.test(o) && P && !G._tempting) {
        G._tempting = true;
        try { tempt(P); } catch (e) {}
        finally { G._tempting = false; }
      }
      return r;
    };
  }

  try { window.RULES_RING = { version: VERSION, tempt: tempt }; } catch (e) {}
})();
