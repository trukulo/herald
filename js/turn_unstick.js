/* Herald · vigilante de «el turno de la IA no avanza».
   Si en el turno de la IA no cambia nada (registro, pila, manos, campo, vidas) durante 6 s y no hay una decisión real
   esperando al jugador (bloqueos), se averigua qué lo retiene, se libera y se deja constancia en el registro y en la
   consola. Si tras liberarlo sigue sin avanzar, se cierra el turno. No toca reglas: solo desbloquea lo que ya estaba
   parado. Consola: __turnUnstick.status(). */
(function () {
  'use strict';
  if (window.__TURN_UNSTICK__) return;
  window.__TURN_UNSTICK__ = true;
  var STALL = 6000, GRACE = 3500;
  var last = { sig: '', at: 0, freed: 0 };
  /* últimos errores internos: un fallo dentro de un callback o una promesa no avisa y deja el turno parado sin explicación */
  var errors = [];
  function noteErr(m) {
    try { errors.push({ at: Date.now(), msg: String(m).slice(0, 200) }); if (errors.length > 8) errors.shift(); } catch (e) { }
  }
  try {
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('error', function (e) { noteErr((e && e.message || 'error') + ' @' + String((e && e.filename) || '').split('/').pop() + ':' + ((e && e.lineno) || 0)); });
      window.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; noteErr('promesa: ' + ((r && r.message) || r)); });
    }
    if (typeof console !== 'undefined' && console.error && !console.error.__tu) {
      var ce = console.error; console.error = function () { try { noteErr(Array.prototype.slice.call(arguments).map(function (a) { return (a && a.message) || String(a); }).join(' ')); } catch (e) { } return ce.apply(this, arguments); };
      console.error.__tu = true;
    }
  } catch (e) { }
  function recentErr(now) {
    var e = errors[errors.length - 1];
    return (e && now - e.at < 60000) ? e.msg : '';
  }
  var TX = {
    es: { r: 'El turno de la IA estaba parado ({c}); se reanuda.', f: 'Sigue sin avanzar: se cierra el turno de la IA.',
      c: { stackAsk: 'esperando tu respuesta en la pila', flashAsk: 'esperando la ventana de destello', stackPay: 'esperando un pago de contrahechizo', rulesPick: 'un selector abierto', stack: 'hechizos sin resolver en la pila', unknown: 'causa desconocida' } },
    en: { r: 'The AI turn was stuck ({c}); resuming.', f: 'Still not moving: ending the AI turn.',
      c: { stackAsk: 'waiting for your response on the stack', flashAsk: 'waiting on the flash window', stackPay: 'waiting on a counterspell payment', rulesPick: 'an open picker', stack: 'unresolved spells on the stack', unknown: 'unknown cause' } },
    fr: { r: 'Le tour de l’IA était bloqué ({c}) ; reprise.', f: 'Toujours bloqué : fin du tour de l’IA.',
      c: { stackAsk: 'attente de votre réponse sur la pile', flashAsk: 'attente de la fenêtre d’éclair', stackPay: 'attente d’un paiement de contresort', rulesPick: 'un sélecteur ouvert', stack: 'sorts non résolus sur la pile', unknown: 'cause inconnue' } }
  };
  function lang() { var l = String((typeof LANG !== 'undefined' && LANG) || 'es').slice(0, 2); return TX[l] ? l : 'es'; }
  function game() { try { return (typeof G !== 'undefined' && G) ? G : null; } catch (e) { return null; } }
  function say(k, c) { var t = TX[lang()]; return k === 'r' ? t.r.replace('{c}', t.c[c] || t.c.unknown) : t[k]; }
  function logIt(msg) { try { if (typeof logLine === 'function') logLine(msg, 'ai'); } catch (e) { } }

  function signature(g) {
    var n = function (a) { return (a && a.length) || 0; };
    var st = (typeof window.__stackInfo === 'function') ? window.__stackInfo() : { len: 0, paused: false };
    return [g.turnNo, g.turn, g.phase, n(g.log), st.len, st.paused ? 1 : 0, n(g.you && g.you.hand), n(g.ai && g.ai.hand),
      n(g.you && g.you.bf), n(g.ai && g.ai.bf), g.you && g.you.life, g.ai && g.ai.life, n(g.you && g.you.gy), n(g.ai && g.ai.gy)].join('|');
  }
  function cause(g) {
    var has = function (id) { return !!document.getElementById(id); };
    if (has('stackAsk')) return 'stackAsk';
    if (has('stackPay')) return 'stackPay';
    if (has('flashAsk')) return 'flashAsk';
    if (has('rulesPick')) return 'rulesPick';
    var st = (typeof window.__stackInfo === 'function') ? window.__stackInfo() : { len: 0 };
    if (st.len) return 'stack';
    return 'unknown';
  }
  function live(g) {
    try { if (typeof MP !== 'undefined' && MP && MP.live) return false; } catch (e) { }
    return !!(g && g.you && g.ai && !g.over && g.turn === 'ai' && !g.pending && !document.hidden);
  }

  function check(now) {
    now = now || Date.now();
    var g = game();
    if (!live(g)) { last.sig = ''; last.freed = 0; return 'idle'; }
    var sig = signature(g);
    if (sig !== last.sig) { last.sig = sig; last.at = now; last.freed = 0; return 'moving'; }
    var idle = now - last.at;
    /* una persona con la barra de respuesta abierta tiene su propia cuenta atrás: no se le quita la mano */
    var c = cause(g);
    if (!g.auto && (c === 'stackAsk' || c === 'stackPay' || c === 'flashAsk') && idle < 20000) return 'waiting-human';
    if (!last.freed) {
      if (idle < STALL) return 'waiting';
      last.freed = now;
      try { console.warn('[turn-unstick] turno de la IA parado', c, sig); } catch (e) { }
      var re = recentErr(now);
      logIt(say('r', c) + (re ? ' · error: ' + re : ''));
      try { if (typeof window.__stackUnstick === 'function') window.__stackUnstick(); } catch (e) { }
      ['rulesPick'].forEach(function (id) { var el = document.getElementById(id); if (el && g.auto) el.remove(); });
      return 'freed';
    }
    if (now - last.freed >= GRACE) {
      last.freed = 0; last.at = now;
      logIt(say('f'));
      try { if (typeof finishAiTurn === 'function') finishAiTurn(); } catch (e) { try { console.error(e); } catch (e2) { } }
      return 'forced';
    }
    return 'grace';
  }

  /* volcado del estado para poder diagnosticar: __turnUnstick.dump() (también lo copia al portapapeles) */
  function dump() {
    var g = game() || {};
    var bars = ['stackAsk', 'stackPay', 'flashAsk', 'rulesPick', 'stackBar'].filter(function (id) { return !!document.getElementById(id); });
    var info = { turno: g.turnNo, de: g.turn, fase: g.phase, auto: !!g.auto, busy: !!g.busy, pending: !!g.pending,
      pila: (typeof window.__stackInfo === 'function') ? window.__stackInfo() : null, barras: bars,
      manoIA: g.ai && g.ai.hand && g.ai.hand.length, campoIA: g.ai && g.ai.bf && g.ai.bf.map(function (x) { return x.name; }),
      campoTu: g.you && g.you.bf && g.you.bf.map(function (x) { return x.name; }),
      log: (g.log || []).slice(-14), errores: errors.slice(-5) };
    var txt = JSON.stringify(info, null, 1);
    try { console.log(txt); } catch (e) { }
    try { if (navigator.clipboard) navigator.clipboard.writeText(txt); } catch (e) { }
    return info;
  }
  setInterval(function () { try { check(); } catch (e) { } }, 1000);
  window.__turnUnstick = { check: check, dump: dump, status: function () { return { sig: last.sig, idleMs: Date.now() - last.at, freed: !!last.freed }; }, _cfg: function (s, g) { STALL = s; GRACE = g; } };
})();
