/* ============================================================
   rules-neo-dtk · Dash (DTK) y Exploit (DTK)

   Los dos huecos que dejaban a Dragones de Tarkir en el fondo:

   1. Dash {coste} (10 cartas monocolor)
      «Puedes lanzar este hechizo por su coste de dash. Si lo haces,
      gana prisa y vuelve a la mano de su dueño al comienzo del
      próximo paso final.» Antes la palabra no hacía nada: la carta
      solo se podía lanzar por su coste normal, así que las cartas con
      dash caro se quedaban en la mano.
      Ahora, si no hay maná para el coste normal y sí para el dash, la
      carta se lanza por el dash (la IA y el jugador), entra sin
      mareo y vuelve a la mano al cerrar el turno.

   2. Exploit (10 cartas monocolor)
      «Exploit (Cuando esta criatura entra, puedes sacrificar una
      criatura.)» más los pagos «cuando esta criatura explota una
      criatura, …». No había nada: las cartas entraban como cuerpos
      simples. Ahora al entrar se sacrifica la peor criatura (si hay
      otra) y se resuelve la frase de pago.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - Dash se ofrece solo cuando el coste normal no se puede pagar.
       El jugador no elige pagar el dash pudiendo pagar el normal.
     - Exploit no pregunta al jugador humano: sacrifica la peor
       criatura, como ya hace el resto del motor con «sacrifice a
       creature».
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell === 'undefined') return;
  /* interruptor para comparar: `window.__noNeoDtk = true` antes de cargar, o `?nodtk`
     en la dirección (lo usa el banco de pruebas para medir con y sin la capa). */
  const SEARCH = (typeof location !== 'undefined' && location && location.search) ? String(location.search) : '';
  if (window.__noNeoDtk || /[?&]nodtk\b/.test(SEARCH)) return;

  const VERSION = 'rules-neo-dtk 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const cardOf2 = n => { try { return typeof cardOfSafe === 'function' ? cardOfSafe(n) : null; } catch (e) { return null; } };
  const textOf = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const isCrea = x => { try { return typeof isCreature === 'function' ? isCreature(x) : !!(x && x.card && x.card.creature); } catch (e) { return false; } };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rnd.dash': 'Dash: {c} entra con prisa y vuelve a la mano al final del turno.',
        'rnd.dashBack': '{c} vuelve a la mano (dash).',
        'rnd.exploit': 'Explotar: {c} sacrifica a {t}.',
        'rnd.exploitNo': 'Explotar: no hay otra criatura que sacrificar.',
      });
      Object.assign(I18N.en, {
        'rnd.dash': 'Dash: {c} enters with haste and returns to hand at end of turn.',
        'rnd.dashBack': '{c} returns to hand (dash).',
        'rnd.exploit': 'Exploit: {c} sacrifices {t}.',
        'rnd.exploitNo': 'Exploit: no other creature to sacrifice.',
      });
      Object.assign(I18N.fr, {
        'rnd.dash': 'Ruée : {c} arrive avec célérité et revient en main en fin de tour.',
        'rnd.dashBack': '{c} revient en main (ruée).',
        'rnd.exploit': 'Exploit : {c} sacrifie {t}.',
        'rnd.exploitNo': 'Exploit : aucune autre créature à sacrifier.',
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · DASH
     ============================================================ */

  function dashCost(card) {
    if (!card) return null;
    const m = textOf(card).match(/\bdash ((?:\{[^}]+\})+)/i);
    return m ? m[1] : null;
  }

  let DASHING = null;   /* nombre de la carta que se está lanzando por dash */

  if (typeof costOf === 'function') {
    const costBase = costOf;
    costOf = function (card) {
      if (DASHING && card && low(card.name) === DASHING) {
        try { return (typeof manaCost === 'function' ? manaCost(dashCost(card) || '') : costBase.apply(this, arguments)); } catch (e) {}
      }
      return costBase.apply(this, arguments);
    };
  }

  function permByName(P, nm) {
    return ((P && P.bf) || []).filter(x => x && x.card && low(x.card.name) === low(nm));
  }

  function markDashed(id, before) {
    const P = G.turn === 'you' ? G.you : G.ai;
    const fresh = ((P && P.bf) || []).filter(x => x && !before.has(x.id));
    fresh.forEach(x => {
      x._dash = true;
      x.summoning = false;          /* prisa */
      log(T('rnd.dash', { c: nameOf(x) }), who(P));
    });
    paint();
  }

  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      const nm = !asCommander && P && idx >= 0 ? (P.hand || [])[idx] : null;
      const card = nm ? cardOf2(nm) : null;
      if (!card || DASHING) return playBase.apply(this, arguments);
      const dc = dashCost(card);
      if (!dc) return playBase.apply(this, arguments);
      let normal = true, dash = false;
      try { normal = canPay(P, costOf(card), 0); } catch (e) {}
      if (normal) return playBase.apply(this, arguments);
      try { dash = canPay(P, manaCost(dc), 0); } catch (e) {}
      if (!dash) return playBase.apply(this, arguments);
      const before = new Set(((P && P.bf) || []).map(x => x.id));
      DASHING = low(nm);
      let r = false;
      try { r = playBase.apply(this, [P, idx, asCommander]); } finally { DASHING = null; }
      if (r) markDashed(null, before);
      return r;
    };
  }

  /* vuelta a la mano al cerrar el turno */
  if (Array.isArray(window.END_TURN_HOOKS)) {
    window.END_TURN_HOOKS.push(P => {
      if (!P) return;
      const back = (P.bf || []).filter(x => x && x._dash);
      if (!back.length) return;
      back.forEach(x => {
        if (!x.token && P.hand) P.hand.push(x.name || nameOf(x));
        log(T('rnd.dashBack', { c: nameOf(x) }), who(P));
      });
      P.bf = (P.bf || []).filter(x => !x || !x._dash);
      paint();
    });
  }

  /* ============================================================
     2 · EXPLOIT
     ============================================================ */

  function sacrificePerm(P, perm) {
    try { if (window.RULES && typeof window.RULES.sacrifice === 'function') return window.RULES.sacrifice(P, perm); } catch (e) {}
    if (!P || !perm || (P.bf || []).indexOf(perm) < 0) return false;
    P.bf = P.bf.filter(y => y !== perm);
    P.bf.forEach(y => { if (y.equipTo === perm.id) y.equipTo = null; });
    if (!perm.token && !perm._cmd && P.gy) P.gy.push(perm.name || nameOf(perm));
    try { if (!G.over && typeof diesTrigger === 'function') diesTrigger(P, perm); } catch (e) {}
    return true;
  }

  function exploitPayoff(P, perm) {
    const o = textOf(perm && perm.card);
    /* la frase que empieza por «when this creature exploits» */
    const line = o.split(/\n|\.\s+/).map(s => s.trim())
      .find(s => /when(?:ever)? (?:this creature|~|[^,]*?) exploits? a creature/i.test(s));
    if (!line) return;
    const eff = line.replace(/^when(?:ever)? [^,]*exploits? a creature,?\s*/i, '').trim();
    if (!eff) return;
    try {
      applySpell(P, { name: nameOf(perm), type: '', oracle: eff, creature: false, land: false,
        mana: '', colors: (perm.card && perm.card.colors) || [], kw: [] }, nameOf(perm), false, perm);
    } catch (e) {}
  }

  function doExploit(P, perm) {
    if (!P || !perm || !perm.card) return;
    const o = textOf(perm.card);
    if (!/\bexploit\b/i.test(o)) return;
    if (perm._exploited) return;
    perm._exploited = true;
    const others = (P.bf || []).filter(x => x && x !== perm && isCrea(x) && !x._cmd);
    if (!others.length) { log(T('rnd.exploitNo'), who(P)); return; }
    const val = x => {
      const p = (typeof pOf === 'function') ? pOf(x) : ((x.pow || (x.card && x.card.pow) || 0) + (x.a || 0));
      const t2 = (typeof tOf === 'function') ? tOf(x) : ((x.tou || (x.card && x.card.tou) || 0) + (x.b || 0));
      return p + t2 * 1.1 + (x.ctr || 0) * 2;
    };
    const victim = others.slice().sort((a, b) => val(a) - val(b))[0];
    const nm = nameOf(victim);
    if (!sacrificePerm(P, victim)) return;
    log(T('rnd.exploit', { c: nameOf(perm), t: nm }), who(P));
    exploitPayoff(P, perm);
    try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
    paint();
  }

  const EXPLOIT_OFF = /[?&]noexploit\b/.test(SEARCH);
  if (typeof applyTrigger === 'function' && !EXPLOIT_OFF) {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = trigBase.apply(this, arguments);
      try { if (kind === 'etb') doExploit(P, perm); } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_NEO_DTK = { version: VERSION, dashCost, doExploit, exploitPayoff };
})();
