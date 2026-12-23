/* ============================================================
   rules-ninjutsu · «Ninjutsu {cost}» (NEO, 18 cartas)
   ------------------------------------------------------------
   La palabra clave no hacía nada: la carta con ninjutsu en la
   mano solo se podía lanzar pagando su coste normal.

   Ahora, en tu fase de combate, cada carta de la mano con
   «Ninjutsu {coste}» lleva un botón «忍». Al pulsarlo se paga el
   coste de ninjutsu, un atacante tuyo vuelve a la mano y la carta
   entra al campo girada y atacando (se suma a los atacantes).

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - El motor resuelve el combate de una vez, así que no hay
       ventana después de declarar bloqueadores. El botón se usa en
       la fase de combate, antes de atacar, y el atacante que vuelve
       a la mano es uno de los que ya has marcado como atacantes
       (si no has marcado ninguno, se ofrece cualquiera que pueda
       atacar).
     - Es solo para el jugador: la IA no usa ninjutsu.
     - La criatura entra con sus disparos de «entra al campo»; los
       que dicen «enters from your hand» no se cumplen.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell === 'undefined') return;

  const VERSION = 'rules-ninjutsu 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));
  const has = (x, k) => (typeof hasKw === 'function'
    ? hasKw(x, k)
    : (x && x.card && (x.card.kw || []).map(low).indexOf(k) >= 0));
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rnj.btn': '忍',
        'rnj.title': 'Ninjutsu {cost}: un atacante vuelve a la mano.',
        'rnj.pick': 'Elige el atacante que vuelve a la mano',
        'rnj.pickSub': 'La carta entra girada y atacando.',
        'rnj.done': '{a} vuelve a la mano; {c} entra atacando.',
        'rnj.none': 'Ninjutsu: marca primero un atacante.'
      });
      Object.assign(I18N.en, {
        'rnj.btn': '忍',
        'rnj.title': 'Ninjutsu {cost}: return an attacker to its owner’s hand.',
        'rnj.pick': 'Choose the attacker to return to hand',
        'rnj.pickSub': 'The card enters tapped and attacking.',
        'rnj.done': '{a} returns to hand; {c} enters attacking.',
        'rnj.none': 'Ninjutsu: choose an attacker first.'
      });
      Object.assign(I18N.fr, {
        'rnj.btn': '忍',
        'rnj.title': 'Ninjutsu {cost} : renvoyez un attaquant en main.',
        'rnj.pick': 'Choisissez l’attaquant renvoyé en main',
        'rnj.pickSub': 'La carte arrive engagée et attaquante.',
        'rnj.done': '{a} revient en main ; {c} arrive en attaque.',
        'rnj.none': 'Ninjutsu : choisissez d’abord un attaquant.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · LEER EL COSTE DE NINJUTSU
     ============================================================ */
  function ninjutsuCost(cardOrText) {
    const t = typeof cardOrText === 'string' ? cardOrText : enText(cardOrText);
    const m = t.match(/ninjutsu (\{[^}]+\}(?:\{[^}]+\})*)/i);
    return m ? m[1] : null;
  }

  /* ============================================================
     2 · A QUIÉN PUEDE VOLVER
     ============================================================ */
  function attackers(P) {
    const sel = (G && G.selected) || null;
    const pool = ((P && P.bf) || []).filter(x => x && x.card && isCrea(x));
    const chosen = pool.filter(x => sel && typeof sel.has === 'function' && sel.has(x.id));
    const free = pool.filter(x => !chosen.includes(x) && !x.tapped && !x.summoning && !has(x, 'defender'));
    return chosen.concat(free);
  }

  function canNinjutsu(P, idx) {
    if (!P || P !== G.you || !G || G.over) return false;
    if (G.turn !== 'you' || G.phase !== 'combat') return false;
    const card = cardFrom(P, idx);
    if (!card || !ninjutsuCost(card)) return false;
    return attackers(P).length > 0;
  }

  function cardFrom(P, idx) {
    const nm = (P && P.hand || [])[idx];
    if (nm == null) return null;
    try {
      return typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null;
    } catch (e) { return null; }
  }

  /* ============================================================
     3 · HACER EL NINJUTSU
     ============================================================ */
  function toHand(P, perm) {
    const at = (P.bf || []).indexOf(perm);
    if (at < 0) return false;
    P.bf.splice(at, 1);
    P.bf.forEach(y => { if (y && y.equipTo === perm.id) y.equipTo = null; });
    if (!perm.token && P.hand) P.hand.push(perm.name || nameOf(perm));
    if (G && G.selected && typeof G.selected.delete === 'function') G.selected.delete(perm.id);
    return true;
  }

  function doNinjutsu(P, idx, attacker, quiet) {
    if (!P || P !== G.you || !G || G.over) return false;
    if (G.turn !== 'you' || G.phase !== 'combat') return false;
    return performNinjutsu(P, idx, attacker, quiet);
  }

  /* el cambio en sí: lo usan el botón del jugador y la IA */
  function performNinjutsu(P, idx, attacker, quiet) {
    if (!P || !G || G.over) return false;
    const card = cardFrom(P, idx);
    const cost = ninjutsuCost(card);
    if (!cost || !attacker) return false;

    const mana = (typeof manaCost === 'function') ? manaCost(cost) : cost;
    if (typeof canPay === 'function' && !canPay(P, mana, 0)) return false;
    const paid = (typeof payMana === 'function') ? payMana(P, mana, 0) : true;
    if (!paid) return false;

    const backName = nameOf(attacker);
    toHand(P, attacker);
    P.hand.splice(idx, 1);

    const perm = (typeof instantiate === 'function')
      ? instantiate(card.name, false, P.deck)
      : { id: Math.random(), name: card.name, card: card };
    perm.tapped = true;
    perm.summoning = false;
    perm.attacking = true;
    P.bf.push(perm);
    if (G.selected && typeof G.selected.add === 'function') G.selected.add(perm.id);

    if (!quiet) log(T('rnj.done', { a: backName, c: nameOf(perm) }), P === G.you ? 'you' : 'ai');
    try { if (typeof applyTrigger === 'function') applyTrigger(P, perm, 'etb'); } catch (e) {}
    paint();
    return true;
  }

  /* ============================================================
     5 · LA IA TAMBIÉN LO USA
     ------------------------------------------------------------
     Antes solo el jugador (botón) podía usar ninjutsu; la IA no, y en
     una partida IA contra IA (banco y simulador) nadie lo usaba. Ahora
     lo usan la IA rival y el piloto automático: en el combate, la IA
     cambia su peor atacante por un ninja de la mano si el ninja mejora
     al que vuelve y puede pagar el coste.
     Aproximaciones (ver PLAN-REGLAS.md):
       - Se hace antes de declarar bloqueadores (igual que el botón).
       - No se cambia un atacante por un ninja de valor igual o menor.
       - El ninja no se vuelve a cambiar en el mismo combate.
     ============================================================ */
  function aiPlays(P) {
    if (!P || !G || G.over) return false;
    if (P !== G.ai && !(G.auto && P === G.you)) return false;
    return G.turn === (P === G.you ? 'you' : 'ai');
  }

  function cardScore(x) {
    const c = (x && x.card) || {};
    const p = Number(c.pow != null ? c.pow : (x && x.pow)) || 0;
    const t = Number(c.tou != null ? c.tou : (x && x.tou)) || 0;
    return (Number(c.cmc) || 0) + p + t;
  }

  function aiAttack(P, chosen) {
    if (!aiPlays(P) || !Array.isArray(chosen) || !chosen.length) return 0;
    let n = 0;
    for (let round = 0; round < 2; round++) {
      let bi = -1, bestScore = -1;
      for (let i = 0; i < (P.hand || []).length; i++) {
        const card = cardFrom(P, i);
        const cost = card ? ninjutsuCost(card) : null;
        if (!cost) continue;
        let mana = cost;
        try { mana = (typeof manaCost === 'function') ? manaCost(cost) : cost; } catch (e) { continue; }
        if (typeof canPay === 'function' && !canPay(P, mana, 0)) continue;
        let sc = 0;
        try { sc = cardScore({ card: card }); } catch (e) { sc = 0; }
        if (sc > bestScore) { bestScore = sc; bi = i; }
      }
      if (bi < 0) break;
      let worst = -1, worstScore = 1e9;
      for (let j = 0; j < chosen.length; j++) {
        const a = chosen[j];
        if (!a || a.tapped) continue;
        let sc = 0;
        try { sc = cardScore(a); } catch (e) { sc = 0; }
        if (sc < worstScore) { worstScore = sc; worst = j; }
      }
      if (worst < 0 || bestScore <= worstScore) break;
      const attacker = chosen[worst];
      const ok = performNinjutsu(P, bi, attacker, true);
      if (!ok) break;
      const ninja = P.bf[P.bf.length - 1];
      if (ninja) chosen[worst] = ninja;
      n++;
    }
    return n;
  }

  /* ============================================================
     4 · EL BOTÓN «忍» DE LA MANO
     ============================================================ */
  if (typeof document !== 'undefined' && typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      const r = rbBase.apply(this, arguments);
      try { paintHand(); } catch (e) {}
      return r;
    };
  }

  function paintHand() {
    const box = document.getElementById('jYouHand');
    if (!box || !G || !G.you) return;
    const nodes = box.querySelectorAll('.hcard');
    Array.prototype.forEach.call(nodes, el => {
      const idx = +el.dataset.hand;
      const ok = canNinjutsu(G.you, idx);
      const old = el.querySelector('.rnj-nin');
      if (!ok) { if (old) old.remove(); return; }
      if (old) return;
      const card = cardFrom(G.you, idx);
      const cost = ninjutsuCost(card);
      const b = document.createElement('button');
      b.className = 'rnj-nin';
      b.type = 'button';
      b.textContent = T('rnj.btn');
      b.title = T('rnj.title', { cost: cost });
      b.style.cssText = 'position:absolute;right:3px;bottom:3px;z-index:8;min-width:18px;height:18px;' +
        'padding:0 4px;border-radius:6px;border:1px solid #e2ffec;background:#9fe0b4;color:#06150c;' +
        'font:600 11px/1 system-ui,sans-serif;cursor:pointer;';
      b.onclick = ev => {
        ev.preventDefault(); ev.stopPropagation();
        const pool = attackers(G.you);
        if (!pool.length) { try { toast(T('rnj.none')); } catch (e) {} return; }
        const go = perm => doNinjutsu(G.you, idx, perm, false);
        if (typeof picker === 'function' && !(typeof autoPilot === 'function' && autoPilot())) {
          picker(T('rnj.pick'), T('rnj.pickSub'),
            pool.map(x => ({
              label: nameOf(x),
              tip: nameOf(x),
              img: (typeof cardImg === 'function' ? cardImg(x.card) : '')
            })),
            i => { if (pool[i]) go(pool[i]); });
        } else go(pool[0]);
      };
      el.appendChild(b);
    });
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.NINJUTSU = { version: VERSION, ninjutsuCost, attackers, canNinjutsu, doNinjutsu, aiAttack };
})();
