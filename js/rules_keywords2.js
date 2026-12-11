/* ============================================================
   rules-keywords2 · Mecánicas sin leer de los 16 sets
   ------------------------------------------------------------
   `tools/rules_scan.mjs` marcó cuatro palabras clave que el motor
   no leía en ninguna parte: For mirrodin!, Hideaway N, Enlist y
   Casualty N. Son 38 cartas de ONE, SNC y DMU.

   1. For mirrodin! (ONE, 10 cartas de equipo)
      «When this Equipment enters, create a 2/2 red Rebel creature
      token, then attach this to it.» Se hace al entrar el equipo.

   2. Hideaway N (SNC, 5 cartas)
      «When this permanent enters, look at the top N cards of your
      library, exile one face down, then put the rest on the
      bottom in a random order.» El permanente lleva un botón «▶»
      para jugar la carta escondida, con la condición de la carta
      ya cumplida (el motor no tiene ventanas de disparo para
      atacar, lanzar o robar con esta precisión).

   3. Enlist (DMU, 11 cartas)
      «As this creature attacks, you may tap a nonattacking
      creature you control without summoning sickness. When you
      do, add its power to this creature's until end of turn.»
      Se elige sola la criatura de más fuerza que pueda girarse.

   4. Casualty N (SNC, 12 cartas)
      «As you cast this spell, you may sacrifice a creature with
      power N or greater. When you do, copy this spell.» Si hay
      una criatura que sirva, se sacrifica la de menos fuerza y el
      efecto se resuelve dos veces (la copia usa el mismo
      objetivo, porque el motor elige el objetivo, no el jugador).

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - For mirrodin!: `attachEquip` del motor puede volver a
       anexar el equipo a otra criatura después del disparo.
     - Hideaway: la carta escondida se juega con el botón «▶»; no
       se espera a la condición exacta de cada carta.
     - Enlist no pregunta: usa la criatura de más fuerza que no
       ataca y no está girada. El «scry 2» de Guardian of New
       Benalia no se dispara.
     - Casualty: la copia no puede elegir otro objetivo y «Casualty
       X» (Ob Nixilis) usa la criatura de menos fuerza.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-keywords2 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));
  const powOfX = x => { try { return typeof pwOf === 'function' ? pwOf(x) : (Number(x && x.pow) || 0) + (Number(x && x.a) || 0); } catch (e) { return 0; } };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'kw2.rebel': 'For mirrodin!: {t} Rebel 2/2 entra y {e} se le anexa.',
        'kw2.hide': 'Hideaway {n}: {c} queda escondida.',
        'kw2.hidePlay': 'Jugar la carta escondida',
        'kw2.hideDone': 'Hideaway: juegas {c} sin pagar su coste.',
        'kw2.enlist': 'Enlist: {c} gira y suma {p} a {a}.',
        'kw2.casualty': 'Casualty {n}: sacrificas {c} y el hechizo se copia.'
      });
      Object.assign(I18N.en, {
        'kw2.rebel': 'For mirrodin!: a 2/2 Rebel token enters and {e} is attached to it.',
        'kw2.hide': 'Hideaway {n}: {c} is hidden.',
        'kw2.hidePlay': 'Play the hidden card',
        'kw2.hideDone': 'Hideaway: you play {c} without paying its mana cost.',
        'kw2.enlist': 'Enlist: {c} taps and adds {p} to {a}.',
        'kw2.casualty': 'Casualty {n}: you sacrifice {c} and the spell is copied.'
      });
      Object.assign(I18N.fr, {
        'kw2.rebel': 'For mirrodin! : un jeton Rebelle 2/2 arrive et {e} lui est attaché.',
        'kw2.hide': 'Hideaway {n} : {c} est cachée.',
        'kw2.hidePlay': 'Jouer la carte cachée',
        'kw2.hideDone': 'Hideaway : vous jouez {c} sans payer son coût.',
        'kw2.enlist': 'Enlist : {c} s’engage et ajoute {p} à {a}.',
        'kw2.casualty': 'Casualty {n} : vous sacrifiez {c} et le sort est copié.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · FOR MIRRODIN!
     ============================================================ */
  const hasMirrodin = c => /for mirrodin!/i.test(enText(c));

  function makeRebel(P) {
    const spec = { name: 'Rebel', creature: true, cols: ['R'], pt: { p: 2, t: 2 }, kw: [], tapped: false };
    try {
      if (typeof spawnToken === 'function') return spawnToken(P, spec);
    } catch (e) {}
    const card = {
      name: 'Rebel', tok: 'Rebel', creature: true, land: false, basic: false,
      type: 'Token Creature — Rebel', colors: ['R'], ci: ['R'], prod: [], img: '', sm: '',
      cmc: 0, mana: '', oracle: '', pow: 2, tou: 2, rarity: 'common', kw: [], legendary: false, set: '', token: true
    };
    const perm = { id: 'tok' + Math.random().toString(36).slice(2), name: 'Rebel', card, tapped: false, dmg: 0, summoning: true, token: true, pow: 2, tou: 2, a: 0, b: 0, ctr: 0, mctr: 0, attached: null };
    (P.bf = P.bf || []).push(perm);
    return perm;
  }

  function doMirrodin(P, perm) {
    if (!perm || !perm.card || !hasMirrodin(perm.card)) return false;
    if (perm._mirrodinDone) return false;
    perm._mirrodinDone = true;
    const tok = makeRebel(P);
    if (tok) perm.equipTo = tok.id;
    log(T('kw2.rebel', { t: nameOf(tok), e: nameOf(perm) }), who(P));
    paint();
    return true;
  }

  /* ============================================================
     2 · HIDEAWAY N
     ============================================================ */
  function hideawayN(text) {
    const m = String(text || '').match(/hideaway (\d+)/i);
    return m ? +m[1] : 0;
  }

  function doHideaway(P, perm) {
    const n = hideawayN(enText(perm && perm.card));
    if (!P || !perm || !n || !(P.lib || []).length) return false;
    if (perm._hideawayDone) return false;
    perm._hideawayDone = true;
    const top = P.lib.splice(0, n);
    if (!top.length) return false;
    const rank = nm => { try { return Number((cardOfSafe(nm) || {}).cmc) || 0; } catch (e) { return 0; } };
    top.sort((a, b) => rank(b) - rank(a));
    const hidden = top.shift();
    perm._hideaway = hidden;
    /* el resto va al fondo, en orden aleatorio */
    if (top.length) P.lib.push.apply(P.lib, top.sort(() => Math.random() - 0.5));
    log(T('kw2.hide', { n: n, c: hidden }), who(P));
    paint();
    return true;
  }

  function playHidden(P, perm) {
    const nm = perm && perm._hideaway;
    if (!P || !perm || !nm) return false;
    let card = null;
    try { card = typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null; } catch (e) { card = null; }
    if (!card) return false;
    perm._hideaway = null;
    const permCard = !!(card.creature || (typeof isPermanentCard === 'function' && isPermanentCard(card)) || card.land);
    if (permCard) {
      try {
        const pm = typeof instantiate === 'function'
          ? instantiate(card.name, false, P.deck)
          : { id: Math.random(), name: card.name, card: card, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, mctr: 0 };
        if (card.land) pm.tapped = false;
        pm.summoning = !!card.creature;
        (P.bf = P.bf || []).push(pm);
        try { if (typeof applyTrigger === 'function') applyTrigger(P, pm, 'etb'); } catch (e) {}
      } catch (e) { return false; }
    } else {
      try {
        if (typeof applySpell === 'function') applySpell(P, card, card.name);
        (P.gy = P.gy || []).push(card.name);
      } catch (e) { return false; }
    }
    log(T('kw2.hideDone', { c: nm }), who(P));
    paint();
    return true;
  }

  /* ============================================================
     3 · ENLIST
     ============================================================ */
  function hasEnlist(c) { return /\benlist\b/i.test(enText(c)); }

  function attackingNow(x) {
    if (!x) return false;
    if (x.attacking) return true;
    return (G.attackers || []).indexOf(x) >= 0;
  }

  function enlistPool(P, perm) {
    return ((P && P.bf) || []).filter(x => x && x !== perm && x.card && isCrea(x) &&
      !x.tapped && !x.summoning && !attackingNow(x));
  }

  function doEnlist(P, perm) {
    if (!P || !perm || !perm.card || !hasEnlist(perm.card) || perm._enlistTurn === ((G && G.turnNo) || 0)) return false;
    const pool = enlistPool(P, perm).sort((a, b) => powOfX(b) - powOfX(a));
    const helper = pool[0];
    if (!helper) return false;
    perm._enlistTurn = (G && G.turnNo) || 0;
    helper.tapped = true;
    const p = powOfX(helper);
    perm.a = (perm.a || 0) + p;
    perm.tempBoostP = (perm.tempBoostP || 0) + p;
    log(T('kw2.enlist', { c: nameOf(helper), p: p, a: nameOf(perm) }), who(P));
    paint();
    return true;
  }

  /* ============================================================
     4 · CASUALTY N
     ============================================================ */
  function casualtyN(text) {
    const m = String(text || '').match(/\bcasualty (\d+|x)\b/i);
    if (!m) return 0;
    return /x/i.test(m[1]) ? -1 : +m[1];
  }

  function sacrifice(P, perm) {
    try {
      if (window.RULES && typeof window.RULES.sacrifice === 'function') return window.RULES.sacrifice(P, perm);
    } catch (e) {}
    if (!P || (P.bf || []).indexOf(perm) < 0) return false;
    P.bf = P.bf.filter(y => y !== perm);
    P.bf.forEach(y => { if (y.equipTo === perm.id) y.equipTo = null; });
    if (!perm.token && P.gy) P.gy.push(perm.name);
    try { if (!G.over && typeof diesTrigger === 'function') diesTrigger(P, perm); } catch (e) {}
    return true;
  }

  /* la criatura de menos fuerza que llegue al umbral (o cualquiera para X) */
  function casualtyVictim(P, n) {
    const pool = ((P && P.bf) || []).filter(x => x && x.card && isCrea(x));
    const ok = n < 0 ? pool : pool.filter(x => powOfX(x) >= n);
    if (!ok.length) return null;
    return ok.sort((a, b) => powOfX(a) - powOfX(b))[0];
  }

  /* ============================================================
     GANCHOS
     ============================================================ */
  if (typeof applyTrigger === 'function') {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = trigBase.apply(this, arguments);
      try {
        if (kind === 'etb') { doMirrodin(P, perm); doHideaway(P, perm); }
        else if (kind === 'attack') doEnlist(P, perm);
      } catch (e) {}
      return r;
    };
  }

  if (typeof applySpell === 'function') {
    const aplBase = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      if (!P || !card) return aplBase.apply(this, arguments);
      let n = 0;
      try { n = casualtyN(enText(card)); } catch (e) { n = 0; }
      if (!n) return aplBase.apply(this, arguments);
      const victim = casualtyVictim(P, n);
      if (!victim) return aplBase.apply(this, arguments);
      if (!sacrifice(P, victim)) return aplBase.apply(this, arguments);
      log(T('kw2.casualty', { n: n < 0 ? 'X' : n, c: nameOf(victim) }), who(P));
      const r = aplBase.apply(this, arguments);
      try { aplBase.call(this, P, card, srcName, quiet, arguments[4]); } catch (e) {}
      return r;
    };
  }

  /* ---------- botón «▶» para la carta escondida ---------- */
  function paintHidden() {
    const box = typeof document !== 'undefined' ? document.getElementById('jYouBf') : null;
    if (!box || !G || !G.you) return;
    (G.you.bf || []).forEach(perm => {
      const el = box.querySelector('.bcard[data-perm="' + perm.id + '"]');
      if (!el) return;
      const old = el.querySelector('.kw2-hide');
      if (!perm._hideaway) { if (old) old.remove(); return; }
      if (old) return;
      const b = document.createElement('button');
      b.className = 'kw2-hide';
      b.type = 'button';
      b.textContent = '▶';
      b.title = T('kw2.hidePlay');
      b.style.cssText = 'position:absolute;right:3px;top:3px;z-index:9;min-width:18px;height:18px;' +
        'padding:0 4px;border-radius:6px;border:1px solid #ffe9c2;background:#9ad7f2;color:#08191f;' +
        'font:600 11px/1 system-ui,sans-serif;cursor:pointer;';
      b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); try { playHidden(G.you, perm); } catch (e) {} };
      el.appendChild(b);
    });
  }

  if (typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      const r = rbBase.apply(this, arguments);
      try { paintHidden(); } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.KW2 = {
    version: VERSION, hasMirrodin, doMirrodin, hideawayN, doHideaway, playHidden,
    hasEnlist, enlistPool, doEnlist, casualtyN, casualtyVictim, sacrifice
  };
})();
