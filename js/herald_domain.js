/* Pure domain transitions shared by the game and its property tests.
 * This file has no DOM, timers, storage, or card-database dependencies.
 */
(function (root, factory) {
  const domain = factory();
  if (typeof module === 'object' && module.exports) module.exports = domain;
  if (root) root.HeraldDomain = domain;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function applyCounterDelta(plus, minus, amount) {
    let p = Math.max(0, Math.round(Number(plus) || 0));
    let m = Math.max(0, Math.round(Number(minus) || 0));
    let n = Math.round(Number(amount) || 0);

    // Normalize legacy or externally restored states before applying a change.
    const overlap = Math.min(p, m);
    p -= overlap;
    m -= overlap;

    if (n > 0) {
      const cancel = Math.min(m, n);
      m -= cancel;
      p += n - cancel;
    } else if (n < 0) {
      const cancel = Math.min(p, -n);
      p -= cancel;
      m += -n - cancel;
    }
    return { plus: p, minus: m };
  }

  const TRANSITIONS = Object.freeze({
    BEGIN_COMBAT: Object.freeze({ main1: 'combat' }),
    PASS_COMBAT: Object.freeze({ combat: 'main2' }),
    COMBAT_RESOLVED: Object.freeze({ combat: 'main2' }),
    END_TURN: Object.freeze({ main2: 'end' }),
    FORCE_END: Object.freeze({ main1: 'end', combat: 'end', main2: 'end' }),
    NEW_TURN: Object.freeze({ end: 'main1' })
  });

  function transitionPhase(current, event) {
    const table = TRANSITIONS[event];
    return table && Object.prototype.hasOwnProperty.call(table, current)
      ? table[current]
      : null;
  }

  // Exactly one layer owns the movement animation for a combat event.
  function combatAnimationOwner(tableFxActive) {
    return tableFxActive ? 'table' : 'cinematic';
  }

  return Object.freeze({ applyCounterDelta, transitionPhase, combatAnimationOwner });
});
