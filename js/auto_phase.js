/* ===== auto-phase · pasar de fase cuando no hay nada que hacer =====
   Pedido: «cuando no haya nada pendiente ni posible de hacer por ambas partes,
   pasar de fase». La capa no cambia ninguna regla: solo hace antes lo que haría
   el botón de fase (`#jNext`) cuando el resultado es el mismo que no pulsarlo.

   Qué hace
   --------
   En tu turno, si no queda ninguna acción posible, la fase avanza sola:

     main1  · sin cartas jugables, comandante ni habilidades ◈   -> combate
     combate· sin criaturas que puedan atacar ni atacantes marcados -> main2
     main2  · sin nada jugable                                    -> fin de turno

   Con 520 ms entre pasos (para que se vea el recorrido) y una línea en el
   registro al cerrar el turno. En cuanto hay una sola acción posible —carta de
   la mano con luz, comandante lanzable, habilidad activada ◈, criatura sin
   girar que pueda atacar o atacantes ya marcados— el tablero se queda
   esperando como siempre; la capa nunca decide por el jugador.

   Cuándo no actúa
   ---------------
   Turno de la IA, piloto automático (`G.auto`), multijugador (`MP.live`),
   `G.busy`, `G.pending` (bloqueos), selector de reglas abierto (`#rulesPick`),
   pila de hechizos (`#stackBar`), mulligan (`#jMullOver.on`) ni fin de partida
   (`#jOver.on`).

   Solo presentación: no toca el motor, ni los ids, ni el estado guardado.
   Se enlaza al final del body en los cuatro tableros (script `auto-phase` →
   `js/auto_phase.js`, sin CSS: `python tmp/inject_link.py auto-phase <ver> --js`).

   Consola: `__autoPhase.status()`, `__autoPhase.off()` / `.on()`, `.check()`.
*/
(function () {
  'use strict';

  var DELAY = 520;          /* ms entre fase y fase */
  var enabled = true;       /* se puede apagar desde la consola */
  var timer = 0;            /* paso programado */
  var lastPassAt = 0;       /* último cierre de turno, para no repetir el aviso */

  var MSG = {
    es: 'Sin acciones posibles: se pasa el turno.',
    en: 'Nothing left to do: passing the turn.',
    fr: 'Plus rien à faire : on passe le tour.'
  };

  function game() {
    try { return (typeof G !== 'undefined' && G) ? G : null; } catch (e) { return null; }
  }
  function fn(name) {
    try { return typeof window[name] === 'function' ? window[name] : null; } catch (e) { return null; }
  }
  function lang() {
    try { return typeof LANG !== 'undefined' && MSG[LANG] ? LANG : 'es'; } catch (e) { return 'es'; }
  }
  function mpLive() {
    try { return !!(typeof MP !== 'undefined' && MP && MP.live); } catch (e) { return false; }
  }

  /* nada pendiente en la mesa ni en ningún selector */
  function pending(g) {
    if (g.over || g.busy || g.turn !== 'you') return true;
    if (g.auto) return true;                    /* el piloto lleva el turno */
    if (mpLive()) return true;                  /* manda el anfitrión */
    if (g.pending) return true;                 /* elección de bloqueos */
    if (document.getElementById('rulesPick')) return true;
    if (document.getElementById('stackBar')) return true;
    if (document.getElementById('hpDisc')) return true;   /* elige qué descartar a 7 */
    if (document.getElementById('hpLegend')) return true; /* elige qué leyenda conservar */
    if (document.getElementById('hpTutCard')) return true; /* tutorial en curso */
    var bw = document.getElementById('jBlockWrap');
    if (bw && bw.style.display && bw.style.display !== 'none') return true;
    var ov = document.getElementById('jOver');
    if (ov && ov.classList.contains('on')) return true;
    var mull = document.getElementById('jMullOver');
    if (mull && mull.classList.contains('on')) return true;
    return false;
  }

  /* ¿queda algo que el jugador pueda hacer en esta fase? */
  function canAct(g) {
    var p = g.phase || 'main1';

    if (p === 'combat') {
      if (g.selected && g.selected.size) return true;      /* atacantes ya marcados */
      /* `isCreature` y `hasKw` son `const` de nivel superior: existen como global
         léxico pero NO como propiedad de `window`, así que se llaman por nombre. */
      return (g.you.bf || []).some(function (x) {
        try {
          var cre = (typeof isCreature === 'function') ? isCreature(x) : !!(x && x.card && x.card.creature);
          if (!cre) return false;
          if (x.tapped || x.summoning) return false;
          if (typeof hasKw === 'function' && hasKw(x, 'defender')) return false;
          return true;
        } catch (e) { return true; }
      });
    }

    /* mano: el tablero marca `.off` lo que no se puede jugar (tierra ya jugada,
       maná insuficiente, fase de combate…), así que se lee lo mismo que se ve */
    var cards = document.querySelectorAll('#jYouHand .hcard');
    if (!cards.length && (g.you.hand || []).length) return true;  /* mano sin pintar: no adivinar */
    for (var i = 0; i < cards.length; i++) {
      if (!cards[i].classList.contains('off')) return true;
    }

    /* comandante lanzable (el botón ya viene deshabilitado cuando no lo es) */
    var cc = document.getElementById('jCastCmd');
    if (cc && !cc.disabled) return true;

    /* tierras básicas apartadas en la zona de mando (cmdLands): se pueden jugar
       desde allí mientras no se haya jugado ya una tierra este turno */
    if (g.you.cmdLands && g.you.cmdLands.length && !g.you.landPlayed) return true;
    if (document.querySelector('#jCmd .jcmdland:not([disabled])')) return true;

    /* habilidades activadas de las cartas propias (insignia ◈) */
    if (document.querySelector('#jYouBf .rules-act')) return true;

    return false;
  }

  function paint() {
    try { if (fn('renderBoard')) renderBoard(); } catch (e) {}
    try { if (fn('renderPhase')) renderPhase(); } catch (e) {}
  }

  function passTurn(g) {
    /* tras `endTurn()` la fase pasa a «end» y `busy` queda activo, así que no hay
       bucles; este margen solo evita apilar dos cierres seguidos del mismo turno */
    if (Date.now() - lastPassAt < 1200) return;
    lastPassAt = Date.now();
    try {
      if (fn('logLine')) logLine(MSG[lang()], 'sys');
    } catch (e) {}
    try { if (fn('endTurn')) endTurn(); } catch (e) {}
  }

  function step() {
    timer = 0;
    var g = game();
    if (!enabled || !g || !g.you) return;
    if (pending(g)) return;

    var p = g.phase || 'main1';
    if (p === 'main1') {
      if (canAct(g)) return;
      if (fn('beginCombat')) { try { beginCombat(); } catch (e) { g.phase = 'combat'; paint(); } }
      else { g.phase = 'combat'; paint(); }
      arm();
      return;
    }
    if (p === 'combat') {
      if (canAct(g)) return;
      g.phase = 'main2';
      paint();
      arm();
      return;
    }
    if (p === 'end') return;
    if (canAct(g)) return;
    passTurn(g);
  }

  function arm() {
    if (!enabled || timer) return;
    timer = setTimeout(step, DELAY);
  }

  /* cada repintado de fase es una oportunidad: cambiar de turno, jugar una carta,
     resolver un combate… todo pasa por aquí */
  var rp = fn('renderPhase');
  if (rp) {
    renderPhase = function () {
      var out = rp.apply(this, arguments);
      try { arm(); } catch (e) {}
      return out;
    };
  }

  /* primera comprobación al cargar (partida reanudada, pestaña ya en juego) */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm);
  else setTimeout(arm, 0);

  window.__autoPhase = {
    status: function () {
      var g = game();
      return {
        enabled: enabled,
        turn: g ? g.turn : null,
        turnNo: g ? g.turnNo : null,
        phase: g ? g.phase : null,
        blocked: g ? pending(g) : null,
        canAct: g && g.you ? canAct(g) : null
      };
    },
    on: function () { enabled = true; arm(); return enabled; },
    off: function () { enabled = false; if (timer) { clearTimeout(timer); timer = 0; } return enabled; },
    check: step
  };
})();
