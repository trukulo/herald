/* ============================================================
   Auras que fijan la fuerza y la resistencia base
   ============================================================
   Frogify, Deep Freeze, Witness Protection, Kasmina's Transmutation,
   Ichthyomorphosis, Noggle the Mind, Unable to Scream, Kenrith's
   Transformation y Mightstone's Animation cambian el P/T base del
   huésped («… has base power and toughness 1/1»). El motor no leía esa
   frase: el Aura solo quitaba habilidades (ya lo hace `losesAll` de
   `rules_more2.js`) y el huésped seguía con su tamaño impreso.

   `pwOf`/`thOf` son `const` y no se pueden envolver, pero su fórmula es
   `pow + a + contadores + bonusOf(x, 'p')`. Por eso el P/T base entra
   como delta en `bonusOf`: `set - pow`. Así queda
   `set + a + contadores`, que es el orden de capas (7b antes de 7c).

   Aproximación: no cambia tipos, colores ni nombres (Frog, Wall, Citizen,
   «named Legitimate Businessperson»); solo fuerza y resistencia.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof bonusOf !== 'function') return;
  if (window.__aurasPT) return;
  window.__aurasPT = true;

  const MARK = '__aurasPTWrap';
  const low = s => String(s || '').toLowerCase();

  function allPerms() {
    return [].concat(
      (G.you && G.you.bf) || [],
      (G.ai && G.ai.bf) || []
    ).filter(x => x && x.card);
  }

  function isAuraCard(c) {
    return !!c && (/aura/i.test(String(c.type || '')) || /^\s*enchant /im.test(String(c.oracle || c.en || '')));
  }

  /* Auras anexadas a `x` (en cualquiera de los dos campos) */
  function aurasOn(x) {
    if (!x || !x.card) return [];
    return allPerms().filter(p => p !== x && p.attachTo === x.id && isAuraCard(p.card));
  }

  /* {p, t} si un Aura anexada fija el P/T base; si no, null */
  function basePT(x) {
    for (const a of aurasOn(x)) {
      const m = low(a.card.oracle || a.card.en).match(/base power and toughness (\d+)\s*\/\s*(\d+)/);
      if (m) return { p: +m[1], t: +m[2] };
    }
    return null;
  }

  const base = bonusOf;
  function bonusWithPT(x, kind) {
    const n = base.apply(this, arguments) || 0;
    if (kind !== 'p' && kind !== 't') return n;
    const s = basePT(x);
    if (!s) return n;
    const cur = kind === 'p' ? (+x.pow || 0) : (+x.tou || 0);
    return n + (kind === 'p' ? s.p : s.t) - cur;
  }
  bonusWithPT[MARK] = true;
  bonusOf = bonusWithPT;

  /* ganchos de prueba */
  window.__aurasPT = { basePT: basePT, aurasOn: aurasOn, mark: MARK };
})();
