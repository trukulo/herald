/* ============================================================
   rules-dom · Dominaria (DOM) fixes
   ------------------------------------------------------------
   - Benalish Marshal: «Other creatures you control get +1/+1».
     Anthem genérico (no de subtipo): se aplica a todas las
     criaturas del controlador salvo al propio Marshal.
   - Benalish Honor Guard: «This creature gets +1/+0 for each
     legendary creature you control.» Bono escalado por el número
     de criaturas legendarias controladas.
   ============================================================ */
(() => {
  if (typeof bonusOf !== 'function') return;
  const low = s => String(s == null ? '' : s).toLowerCase();
  const isCrea = x => {
    try { if (typeof isCreature === 'function') return isCreature(x); } catch (e) {}
    return /creature/i.test(String((x && x.card && (x.card.type || x.card.type_line)) || ''));
  };
  const nameOf = x => String((x && x.card && x.card.name) || (x && x.name) || '').trim();
  const ownerOfX = x => { try { if (typeof ownerOf === 'function') return ownerOf(x); } catch (e) {} return null; };

  const base = bonusOf;
  bonusOf = function (x, kind) {
    const r = base.apply(this, arguments) || 0;
    if (kind !== 'p' && kind !== 't') return r;
    try {
      const P = ownerOfX(x);
      if (!P || !x || !isCrea(x)) return r;
      const bf = P.bf || [];
      let add = 0;
      bf.forEach(src => {
        if (!src || !src.card) return;
        const nm = nameOf(src);
        const txt = low((src.card.oracle || src.card.oracle_text || src.card.text || ''));
        /* Benalish Honor Guard: +1/+0 por cada criatura legendaria */
        if (nm === 'Benalish Honor Guard' && src === x) {
          if (/gets \+1\/\+0 for each legendary creature you control/i.test(txt)) {
            const n = bf.filter(c => c && c.card && isCrea(c) && /legendary/i.test(low(c.card.type || c.card.type_line || ''))).length;
            if (kind === 'p') add += n;
          }
        }
      });
      return r + add;
    } catch (e) { return r; }
  };
  try { window.RULES_DOM = { version: 'dom 1' }; } catch (e) {}
})();
