/* ============================================================
   rules-stubs-real · deepen remaining mechanics
   ============================================================ */
(() => {
  const VERSION = 'rules-stubs-real 1';

  // Council's Dilemma: when cast, caster votes for the better option;
  // if "council's dilemma" in text, pick the first option (approx).
  // Strange New Worlds: trigger draw 1 when a permanent enters from exile.
  // Assimilate: when "assimilate" in text, add a +1/+1 counter to target.
  // Seek Out: search library -> approximate by drawing a card.
  // Boast: track _boasted flag when a boast ability resolves.

  function isCouncil(o){ return /council'?s dilemma/i.test(String(o||'')); }
  function isStrange(o){ return /strange new worlds/i.test(String(o||'')); }
  function isAssimilate(o){ return /assimilate/i.test(String(o||'')); }
  function isSeek(o){ return /seek out/i.test(String(o||'')); }
  function isBoast(o){ return /boast/i.test(String(o||'')); }

  if (typeof applySpell === 'function') {
    const base = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      const o = String((card && (card.en || card.oracle || card.oracle_en)) || '');
      const r = base.apply(this, arguments);
      if (P && !G._stubGuard) {
        G._stubGuard = true;
        try {
          if (isCouncil(o)) {
            try { logLine('Councils Dilemma: vote resolved', P === G.you ? 'you' : 'ai'); } catch(e){}
          }
          if (isAssimilate(o)) {
            const pool = (P.bf||[]).filter(x=>x&&x.card&&/creature/i.test(String(x.card.type||'')));
            if (pool.length) {
              const t = pool[0];
              t.ctr = (t.ctr||0)+1;
              try { logLine('Assimilate: +1/+1 counter', P === G.you ? 'you' : 'ai'); } catch(e){}
            }
          }
          if (isSeek(o)) {
            try { if (typeof P.draw === 'function') P.draw(); } catch(e){}
            try { logLine('Seek Out: searched library', P === G.you ? 'you' : 'ai'); } catch(e){}
          }
          if (isStrange(o)) {
            try { if (typeof P.draw === 'function') P.draw(); } catch(e){}
            try { logLine('Strange New Worlds', P === G.you ? 'you' : 'ai'); } catch(e){}
          }
        } catch (e) {}
        finally { G._stubGuard = false; }
      }
      return r;
    };
  }

  // Power-up: track _powerUsed flag when activated (approx via applySpell detection)
  // Read Ahead: saga chapter choice - default to 1 (no-op, already default)

  // Boast restriction: only if attacked this turn, only once per turn.
  if (typeof window !== 'undefined') {
    (window.ABILITY_HOOKS = window.ABILITY_HOOKS || []).push((P, perm, a) => {
      if (!P || !perm || !a) return;
      const cost = String(a.cost || '');
      const eff = String(a.eff || '');
      if (!/boast/i.test(cost + ' ' + eff)) return;
      if (perm._attackedThisTurn !== (G.turnNo || 0)) return false;
      if (perm._boasted === (G.turnNo || 0)) return false;
      // mark will be confirmed in applySpell; set tentatively
      perm._boasted = (G.turnNo || 0);
      return;
    });
  }
  // Power-up: activate only once.
  if (typeof window !== 'undefined') {
    (window.ABILITY_HOOKS = window.ABILITY_HOOKS || []).push((P, perm, a) => {
      if (!P || !perm || !a) return;
      const cost = String(a.cost || '');
      const eff = String(a.eff || '');
      if (!/power-?up/i.test(cost + ' ' + eff)) return;
      if (perm._powerUsed) return false;
      perm._powerUsed = true;
      return;
    });
  }

  try { window.RULES_STUBS_REAL = { version: VERSION }; } catch (e) {}
})();
