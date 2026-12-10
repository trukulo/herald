/* ============================================================
   rules-replace · efectos de reemplazo (CR 614)
   ------------------------------------------------------------
   Las prevenciones de la carta que se resuelve ya estaban en
   `rules_core` (escudos y `applyPrevention`), pero no las
   **estáticas** de mesa: «If a source would deal damage to you,
   prevent 1 of that damage» (Urza's Armor), «… it deals double
   that damage instead» (Gratuitous Violence, Furnace of Rath),
   «If you would gain life, you gain twice that much life
   instead» (Rhox Faithmender) e «If you would draw a card, draw
   two cards instead» (Alhammarret's Archive).

   Esta capa solo lee los permanentes de las dos mesas y contesta
   a tres preguntas; los ganchos están en el embudo de daño
   (`dealDamage`), en la vida (`gainLife` / `settleGain`) de
   `rules_core` y en el `draw` del motor.

   Aproximaciones:
   - El que recibe elige el orden en CR 616. Aquí la prevención
     se aplica al daño que llega y la duplicación a lo que queda:
     es el orden que menos daño deja al que lo recibe.
   - «If a source you control would deal damage» se comprueba con
     el jugador que reparte el daño, no con el dueño de la carta.
   - La exclusión de Alhammarret's Archive («except the first one
     you draw in each of your draw steps») no se mira.
   - El daño de combate entra por el puente `combatReplacement` de
     `index.html` (jugador, bloqueadores y arrollar), no por
     `dealDamage`.
   - Si esta capa falla, el daño y la vida siguen como antes: los
     llamadores atrapan el error y usan el valor original.
   ============================================================ */
(function () {
  'use strict';
  const VERSION = 'rules-replace 1';
  const low = s => String(s == null ? '' : s).toLowerCase();

  function sides() { return [G && G.you, G && G.ai].filter(Boolean); }

  function permsOf(P) {
    return (P && P.bf ? P.bf : []).filter(x => x && x.card && !x.dead);
  }

  function textOf(perm) {
    if (!perm || !perm.card) return '';
    const c = perm.card;
    let t = '';
    try { t = (typeof enText === 'function' ? enText(c) : '') || ''; } catch (e) { t = ''; }
    if (!t) t = String(c.oracle || c.text || c.oracle_text || '');
    return String(t).replace(/\n/g, ' ');
  }

  function nameOf(c) { return (c && (c.name || c.n)) || ''; }

  function controllerOf(perm) {
    const list = sides();
    for (let i = 0; i < list.length; i++) if (permsOf(list[i]).indexOf(perm) >= 0) return list[i];
    return null;
  }

  function say(msg, P) {
    try {
      const tag = (G && P === G.you) ? 'you' : 'ai';
      if (typeof log === 'function') log(msg, tag);
    } catch (e) {}
  }

  function preventLine(n) {
    try { if (typeof T === 'function') return T('r.preventN', { n: n }); } catch (e) {}
    return n + ' damage prevented.';
  }

  function clauses(t) {
    return String(t || '').split(/\.\s+/).map(s => s.trim()).filter(Boolean);
  }

  function isCreaPerm(x) {
    if (!x) return false;
    if (x.card && x.card.creature) return true;
    try { if (typeof isCrea === 'function') return !!isCrea(x); } catch (e) {}
    return /creature/.test(low(x.card && x.card.type));
  }

  /* ¿la frase protege a este objetivo? */
  function scopeOk(s, C, owner, target, toPlayer) {
    const mine = owner && C && owner === C;
    const toYou = /\bwould be dealt to you\b|\bto you\b/.test(s);
    if (toYou && !/creature|permanent/.test(s)) return toPlayer && mine;
    if (/creatures? you control|permanents? you control|a permanent you control|a creature you control/.test(s)) {
      if (toPlayer || !mine) return false;
      if (/attacking/.test(s) && !(target && (target.attacking || target.attacker))) return false;
      if (/creature/.test(s) && !/permanent/.test(s) && !isCreaPerm(target)) return false;
      return true;
    }
    return false;
  }

  /* cuánto previene una frase estática (Infinity = todo) */
  function preventIn(clause, C, owner, target, toPlayer, kind) {
    const s = low(clause);
    if (s.indexOf('prevent') < 0 || s.indexOf('damage') < 0) return 0;
    if (!/would (?:be dealt|deal)\b/.test(s)) return 0;
    if (/combat damage/.test(s) && kind !== 'combat') return 0;
    if (!scopeOk(s, C, owner, target, toPlayer)) return 0;
    if (/prevent all/.test(s)) return Infinity;
    const m = /prevent (?:the next )?(\d+) (?:of that )?damage/.exec(s);
    if (m) return +m[1];
    return 0;
  }

  /* ¿la frase dobla el daño que reparte `P`? */
  function doublesIn(clause, C, P) {
    const s = low(clause);
    if (s.indexOf('would deal damage') < 0 || s.indexOf('double') < 0) return false;
    if (/damage to you\b/.test(s)) return false;              /* eso es prevención */
    if (/you control would deal damage|creatures? you control would deal damage|source you control would deal damage/.test(s))
      return !!(P && P === C);
    if (/^if a source would deal damage|^if any source would deal damage/.test(s)) return true;
    return false;
  }

  /* Devuelve el daño que llega de verdad (0 si se previene todo). */
  function damage(P, target, n, srcCard, srcName, kind) {
    if (!target || !(n > 0)) return 0;
    const toPlayer = !!target.bf;
    const owner = toPlayer ? target : controllerOf(target);
    let amount = n, prevented = 0, mult = 1;
    const k = kind || 'all';
    sides().forEach(C => permsOf(C).forEach(perm => {
      const t = textOf(perm);
      if (!/prevent|double/i.test(t)) return;
      clauses(t).forEach(cl => {
        const pv = preventIn(cl, C, owner, target, toPlayer, k);
        if (pv > 0) {
          const take = Math.min(amount, pv === Infinity ? amount : pv);
          if (take > 0) { amount -= take; prevented += take; }
          return;
        }
        if (doublesIn(cl, C, P)) {
          mult *= 2;
          say(nameOf(perm.card) + ': damage doubled.', C);
        }
      });
    }));
    if (prevented > 0) say(preventLine(prevented), owner || P);
    return Math.max(0, amount) * mult;
  }

  /* «If you would gain life, you gain twice that much life instead.» */
  function gain(P, n) {
    if (!P || !(n > 0)) return 0;
    let mult = 1, src = null;
    permsOf(P).forEach(perm => {
      const t = low(textOf(perm));
      if (t.indexOf('if you would gain life') < 0) return;
      if (/twice that much life|double that much life/.test(t)) { mult *= 2; src = perm; }
    });
    if (src) say(nameOf(src.card) + ': life gain doubled.', P);
    return n * mult;
  }

  /* «If you would draw a card, draw two cards instead.» */
  function draw(P, n) {
    const k = n == null ? 1 : n;
    if (!P || !(k > 0)) return k;
    let mult = 1, src = null;
    permsOf(P).forEach(perm => {
      const t = low(textOf(perm));
      if (t.indexOf('if you would draw a card') < 0) return;
      if (/draw (?:two|2) cards? instead/.test(t)) { mult *= 2; src = perm; }
    });
    if (src) say(nameOf(src.card) + ': draw doubled.', P);
    return k * mult;
  }

  const REPLACE = {
    version: VERSION,
    damage: damage,
    gain: gain,
    draw: draw,
    /* solo para el banco de pruebas */
    textOf: textOf,
    controllerOf: controllerOf,
    preventIn: preventIn
  };
  try { window.REPLACE = REPLACE; } catch (e) {}

  /* el robo del motor pasa por aquí (el daño y la vida tienen su gancho en
     `rules_core`) */
  try {
    if (typeof draw === 'function' && !draw._replaceHook) {
      const drawBase = draw;
      draw = function rulesDraw(P, n) {
        let k = n == null ? 1 : n;
        try { k = REPLACE.draw(P, k); } catch (e) {}
        return drawBase.call(this, P, k);
      };
      draw._replaceHook = true;
    }
  } catch (e) {}
})();
