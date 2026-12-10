/* ============================================================
   turnhook · puente para los disparos de mantenimiento de las capas
   ------------------------------------------------------------
   `js/rules_core.js`, `js/rules_more.js` y las capas de sets envuelven
   `upkeepTriggers`. Pero el motor llama a su propia copia interna de
   `upkeepTriggers`, que no es global: los envoltorios nunca se
   ejecutaban (suspender nunca quitaba contadores, Fountain of Renewal
   nunca ganaba vida).

   Este archivo se carga ANTES de esas capas y hace dos cosas:

     1. Crea `window.upkeepTriggers`, que llama al mantenimiento real
        del motor (`window.__setRules.upkeepTriggers`). Así las capas
        encuentran la función, la envuelven y su cadena queda en el
        global.
     2. Envuelve `untapAll`, que el motor sí llama al empezar cada
        turno, para ejecutar esa cadena una vez por jugador y turno.

   Nota: el mantenimiento de las capas corre al principio del turno
   (antes del robo), no en el paso de mantenimiento exacto. Para los
   contadores de tiempo y los disparos de «al comienzo de tu
   mantenimiento» el resultado es el mismo en este motor.
   ============================================================ */
(() => {
  const VERSION = 'turnhook 1';

  if (typeof window.upkeepTriggers !== 'function') {
    window.upkeepTriggers = function (P) {
      try {
        if (window.__setRules && typeof window.__setRules.upkeepTriggers === 'function') {
          return window.__setRules.upkeepTriggers(P);
        }
      } catch (e) {}
    };
  }

  /* Cadena de final de turno. `endStepTriggers` y `endTurn` del motor son
     internos (no están en `window`), así que las capas no pueden envolverlos.
     Dejan su trabajo en esta lista y el puente lo ejecuta al empezar el turno
     siguiente, con el jugador que acaba de terminar: el motor sube `turnNo` y
     llama a `untapAll(P)` con el jugador nuevo, que sí es global. */
  if (!Array.isArray(window.END_TURN_HOOKS)) window.END_TURN_HOOKS = [];
  const runEndHooks = P => {
    (window.END_TURN_HOOKS || []).forEach(h => {
      try { if (typeof h === 'function') h(P); } catch (e) {}
    });
  };

  if (typeof window.untapAll === 'function' && !window.untapAll._rsTurnHook) {
    const base = window.untapAll;
    const wrapped = function (P) {
      /* primero se cierra el turno anterior, después empieza el nuevo */
      try {
        if (P && typeof G !== 'undefined' && G) runEndHooks(P === G.you ? G.ai : G.you);
      } catch (e) {}
      const r = base.apply(this, arguments);
      try {
        if (P && typeof window.upkeepTriggers === 'function') window.upkeepTriggers(P);
      } catch (e) {}
      return r;
    };
    wrapped._rsTurnHook = true;
    window.untapAll = wrapped;
  }

  window.RULES_TURNHOOK = { version: VERSION, runEndHooks };
})();
