/* ============================================================
   rules-neo-stx · «modified» de NEO, magecraft y learn de STX
   ------------------------------------------------------------
   Tres cosas que el motor no leía y que pesan en estos sets:

     · NEO · «modified»: una criatura está modificada si lleva
       contadores, un Equipo o un Aura que controlas. La usan 13
       cartas monocolor: «if you control a modified creature»,
       «Modified creatures you control have trample» y
       «gets +2/+0 for each other modified creature you control».
     · STX · magecraft: «Whenever you cast or copy an instant or
       sorcery spell, …». El motor ya dispara «whenever you cast …»,
       pero no la frase con «or copy», así que 15 cartas de STX no
       hacían nada (Archmage Emeritus, Clever Lumimancer…).
     · STX · learn: «Learn.» (19 cartas). Sin mesa auxiliar, se
       juega como «descartas una carta y robas otra».

   Las tres se leen donde el motor ya pregunta: `applySpell` para
   los disparos al lanzar y para learn, `condOk` y `staticKw` para
   las condiciones y las estáticas, y `bonusOf` para el bonus por
   cada criatura modificada.

   Queda fuera (anotado en CAMBIOS.md): Guardians of Oboro («can
   attack as though they didn't have defender»), Flame Discharge
   («X plus 2 if you controlled a modified creature»), los disparos
   al atacar o al morir de NEO (Thundering Raiju, Unforgiving One,
   Akki Ember-Keeper) y la parte de «reveal a Lesson» de learn.
   ============================================================ */
(() => {
  if (typeof applySpell !== 'function') return;

  const VERSION = 'rules-neo-stx 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const typeOf = c => low(c && (c.type || c.type_line));
  const isSpell = c => /\binstant\b|\bsorcery\b/.test(typeOf(c));
  const creatureOf = x => !!(x && x.card && (x.card.creature || /creature/.test(typeOf(x.card))));
  const owner = x => {
    try { if (typeof ownerOf === 'function') return ownerOf(x); } catch (e) {}
    return null;
  };

  /* ============================================================
     1 · MODIFIED (NEO)
     ============================================================ */

  /* contadores, o un Equipo o Aura tuya pegada a la criatura */
  function isModified(x, P) {
    if (!x || !x.card) return false;
    if ((x.ctr || 0) > 0 || (x.mctr || 0) > 0) return true;
    const bf = (P && P.bf) || [];
    return bf.some(s => s && s !== x && (s.equipTo === x.id || s.attachTo === x.id));
  }

  function modifiedCount(P, except) {
    return (((P && P.bf) || []).filter(x => x !== except && creatureOf(x) && isModified(x, P))).length;
  }

  /* condición «if you control a modified creature» (Ambitious Assault…) */
  if (typeof window !== 'undefined' && typeof window.condOk === 'function') {
    const condBase = window.condOk;
    window.condOk = function (P, text) {
      const t = low(text);
      if (/if you control(?:led)? (?:a|an|one or more) modified creature/.test(t)) return modifiedCount(P) > 0;
      return condBase.apply(this, arguments);
    };
  }

  /* «Modified creatures you control have trample» (Kodama of the West Tree) */
  if (typeof staticKw === 'function') {
    const kwBase = staticKw;
    staticKw = function (x, k) {
      if (kwBase.apply(this, arguments)) return true;
      if (!creatureOf(x)) return false;
      const P = owner(x);
      if (!P || !isModified(x, P)) return false;
      const want = low(k);
      if (!want) return false;
      const re = new RegExp('\\b' + want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
      return (P.bf || []).some(s => s && s !== x && /modified creatures you control have\b/.test(low(s.card && s.card.oracle))
        && re.test(low(s.card && s.card.oracle)));
    };
  }

  /* «This creature gets +2/+0 for each other modified creature you control» */
  if (typeof bonusOf === 'function') {
    const bonBase = bonusOf;
    bonusOf = function (x, kind) {
      const n = bonBase.apply(this, arguments);
      if ((kind !== 'p' && kind !== 't') || !x || !x.card) return n;
      const P = owner(x);
      if (!P) return n;
      const m = low(x.card.oracle).match(/this creature gets \+(\d+)\/\+(\d+) for each other modified creature you control/);
      if (!m) return n;
      const c = modifiedCount(P, x);
      return n + (kind === 'p' ? (+m[1]) * c : (+m[2]) * c);
    };
  }

  /* ============================================================
     2 · MAGECRAFT (STX) Y LEARN (STX)
     ============================================================ */

  /* quita «Magecraft — Whenever … ,» y deja la consecuencia */
  function stripTrigger(s) {
    let t = String(s || '');
    const i = t.toLowerCase().indexOf('whenever');
    if (i > 0) t = t.slice(i);            /* fuera «Magecraft — » y otros prefijos */
    return t.replace(/^(whenever|when|at the beginning of)[^,]*,\s*/i, '').trim();
  }

  /* un disparo por cada permanente con magecraft; el efecto se resuelve con
     el propio motor (`applySpell`), como hace el resto de disparos */
  function magecraft(P, spell) {
    const mv = +spell.cmc || 0;
    (P.bf || []).slice().forEach(y => {
      if (!y.card) return;
      String(y.card.oracle || '').split(/\n|\.\s+/).forEach(sent => {
        if (!/whenever you cast or copy an instant or sorcery spell/i.test(sent)) return;
        const eff = stripTrigger(sent).replace(/that spell's mana value/gi, String(mv));
        if (!eff) return;
        applySpell(P, Object.assign({}, y.card, { oracle: eff }), (typeof cardName === 'function' ? cardName(y.card) : ''), true);
      });
    });
  }

  /* learn sin mesa auxiliar: descartas una carta y robas otra */
  function learn(P) {
    if (!P || !P.hand || !P.hand.length) return false;
    try { discardOne(P); } catch (e) { return false; }
    try { draw(P, 1); } catch (e) {}
    return true;
  }

  /* la misma carta resuelta dos veces (copia, modo) no dispara dos veces */
  const fired = (typeof WeakMap === 'function') ? new WeakMap() : null;

  const base = applySpell;
  applySpell = function (P, card, name, quiet) {
    if (!quiet && P && card && isSpell(card)) {
      let once = true;
      if (fired) {
        const at = fired.get(card) || 0;
        const now = Date.now();
        if (now - at < 300) once = false;
        else fired.set(card, now);
      }
      if (once) {
        try { magecraft(P, card); } catch (e) {}
      }
    }
    const r = base.apply(this, arguments);
    try {
      if (!quiet && P && card && isSpell(card) && /\blearn\b/i.test(String(card.oracle || ''))) learn(P);
    } catch (e) {}
    return r;
  };

  try {
    window.RULES_NEO_STX = { version: VERSION, isModified, modifiedCount, magecraft, learn };
  } catch (e) {}
})();
