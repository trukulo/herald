/* ============================================================
   rules-activate · activar una carta que no está en la mesa
   ------------------------------------------------------------
   Dos mecánicas de los sets de la caché que el motor no leía:
   la palabra solo aparecía en la lista de costes que
   `js/rules_core.js` ignora.

   1. Channel (NEO, 23 cartas)
      «Channel — {coste}, Discard this card: efecto».
      En la mano, la carta lleva un botón «⇢». Al pulsarlo se paga
      el coste, la carta se descarta (va al cementerio) y el efecto
      se resuelve con `applySpell`. Si el texto dice «This ability
      costs {1} less to activate for each legendary creature you
      control», se resta genérico por cada criatura legendaria.

   2. Unearth (BRO, 21 cartas)
      «Unearth {coste} (…: Return this card from your graveyard to
      the battlefield. It gains haste. Exile it at the beginning of
      the next end step …)».
      En la vista del cementerio, la carta lleva un botón «⚰». Al
      pulsarlo se paga el coste, la carta entra al campo sin
      mareo de invocación (prisa) y se exilia al empezar el turno
      siguiente, con el puente `window.END_TURN_HOOKS`.

   Channel con {X} (Roaring Earth y Shigeki): X se paga con
   genérico y los dos efectos que el motor no lee se resuelven
   aquí (tierra que pasa a criatura 0/0 con X contadores, y
   devolver X cartas no legendarias del cementerio a la mano).

   Unearth: si el permanente sale del campo por otra vía (muere,
   se sacrifica, vuelve a la mano) la carta se exilia igual, como
   dice la regla.

   La IA usa las dos: antes de lanzar, en su turno, desentierra su
   mejor carta del cementerio y canaliza las cartas que no puede
   lanzar por su coste normal.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - Channel se ofrece en cualquier momento de la partida: es una
       habilidad activada y el motor no tiene prioridad.
     - El efecto de Channel se pasa tal cual a `applySpell`, así
       que lo que el motor no lea (buscar en la biblioteca, «top or
       bottom») no se resuelve.
     - Unearth solo a velocidad de conjuro para el jugador.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell === 'undefined') return;

  const VERSION = 'rules-activate 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const who = P => (G && P === G.you) ? 'you' : 'ai';
  /* el motor no tiene `manaCost` global: el coste se lee con `costOf` */
  const toMana = s => {
    try { if (typeof costOf === 'function') return costOf({ mana: String(s == null ? '' : s) }); } catch (e) {}
    return { generic: 0, colors: {}, raw: '' };
  };
  const isPerm = x => !!(x && (x.card || x.type));
  const isCrea = x => { try { return typeof isCreature === 'function' ? isCreature(x) : /creature/i.test(String((x && (x.card && x.card.type)) || x.type || '')); } catch (e) { return false; } };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rac.channel': '⇢',
        'rac.channelTitle': 'Canalizar {cost}: descarta esta carta. {eff}',
        'rac.channelDone': 'Canalizar {c}: {eff}',
        'rac.channelNo': 'Canalizar: no puedes pagar {cost}.',
        'rac.unearth': '⚰',
        'rac.unearthTitle': 'Unearth {cost}: vuelve al campo con prisa y se exilia al final del turno.',
        'rac.unearthDone': 'Unearth {c}: vuelve al campo con prisa.',
        'rac.unearthExile': 'Unearth: {c} se exilia al final del turno.',
        'rac.unearthNo': 'Unearth: no puedes pagar {cost}.',
        'rac.unearthGate': 'Unearth solo en tu fase principal.',
        'rac.channelLand': 'Canalizar: {n} contadores +1/+1 en {c}, que pasa a ser una criatura 0/0.',
        'rac.channelBack': 'Canalizar: {n} cartas vuelven del cementerio a la mano.'
      });
      Object.assign(I18N.en, {
        'rac.channel': '⇢',
        'rac.channelTitle': 'Channel {cost}: discard this card. {eff}',
        'rac.channelDone': 'Channel {c}: {eff}',
        'rac.channelNo': 'Channel: you cannot pay {cost}.',
        'rac.unearth': '⚰',
        'rac.unearthTitle': 'Unearth {cost}: return it with haste; exile it at the end of the turn.',
        'rac.unearthDone': 'Unearth {c}: it returns with haste.',
        'rac.unearthExile': 'Unearth: {c} is exiled at the end of the turn.',
        'rac.unearthNo': 'Unearth: you cannot pay {cost}.',
        'rac.unearthGate': 'Unearth only in your main phase.',
        'rac.channelLand': 'Channel: {n} +1/+1 counters on {c}, which becomes a 0/0 creature.',
        'rac.channelBack': 'Channel: {n} cards return from the graveyard to hand.'
      });
      Object.assign(I18N.fr, {
        'rac.channel': '⇢',
        'rac.channelTitle': 'Canaliser {cost} : défaussez cette carte. {eff}',
        'rac.channelDone': 'Canaliser {c} : {eff}',
        'rac.channelNo': 'Canaliser : vous ne pouvez pas payer {cost}.',
        'rac.unearth': '⚰',
        'rac.unearthTitle': 'Unearth {cost} : revient avec célérité ; exil au début du prochain tour.',
        'rac.unearthDone': 'Unearth {c} : revient avec célérité.',
        'rac.unearthExile': 'Unearth : {c} est exilée à la fin du tour.',
        'rac.unearthNo': 'Unearth : vous ne pouvez pas payer {cost}.',
        'rac.unearthGate': 'Unearth : seulement à votre phase principale.',
        'rac.channelLand': 'Canaliser : {n} marqueurs +1/+1 sur {c}, qui devient une créature 0/0.',
        'rac.channelBack': 'Canaliser : {n} cartes reviennent du cimetière en main.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · CHANNEL
     ============================================================ */
  function channelInfo(cardOrText) {
    const t = typeof cardOrText === 'string' ? cardOrText : enText(cardOrText);
    const m = t.match(/channel\s*[\u2014\u2013-]\s*((?:\{[^}]+\})+)[^:\n]*:\s*([^\n]+)/i);
    if (!m) return null;
    const x = (m[1].match(/\{X\}/gi) || []).length;   /* Roaring Earth, Shigeki */
    let effect = m[2]
      .replace(/\s*This ability costs \{\d+\} less to activate for each legendary creature you control\.?/i, '')
      .trim();
    if (!effect) return null;
    const red = /This ability costs \{(\d+)\} less to activate for each legendary creature you control/i.exec(m[2]);
    return { cost: m[1], effect: effect, legendRed: red ? +red[1] : 0, x: x };
  }

  function cardFrom(P, idx) {
    const nm = (P && P.hand || [])[idx];
    if (nm == null) return null;
    try { return typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null; }
    catch (e) { return null; }
  }

  function channelCost(P, info, x) {
    const xx = Math.max(0, Math.round(Number(x) || 0));
    let generic = 0;
    const colors = {};
    info.cost.replace(/\{([^}]+)\}/g, (m, k) => {
      if (/^X$/i.test(k)) generic += xx;
      else if (/^\d+$/.test(k)) generic += +k;
      else if ('WUBRG'.indexOf(k) >= 0) colors[k] = (colors[k] || 0) + 1;
      else generic += 1;
      return m;
    });
    if (info.legendRed) {
      const n = ((P && P.bf) || []).filter(x => isPerm(x) && isCrea(x) &&
        /legendary/i.test(String((x.card && x.card.type) || x.type || ''))).length;
      generic = Math.max(0, generic - n * info.legendRed);
    }
    /* un par de llaves por símbolo: `costOf` lee «{GG}» como un genérico */
    const syms = Object.keys(colors).map(c => ('{' + c + '}').repeat(colors[c])).join('');
    return (generic > 0 ? '{' + generic + '}' : '') + syms;
  }

  /* la X más grande que el jugador puede pagar (12 es el tope de la mesa) */
  function maxChannelX(P, info) {
    if (!info || !info.x) return 0;
    for (let x = 12; x > 0; x--) {
      try { if (typeof canPay === 'function' && canPay(P, toMana(channelCost(P, info, x)), 0)) return x; } catch (e) {}
    }
    return 0;
  }

  function canChannel(P, idx) {
    if (!P || !G || G.over) return false;
    const card = cardFrom(P, idx);
    const info = card ? channelInfo(card) : null;
    if (!info) return false;
    try {
      const mana = toMana(channelCost(P, info, 0));
      return typeof canPay === 'function' ? !!canPay(P, mana, 0) : true;
    } catch (e) { return false; }
  }

  function doChannel(P, idx, quiet, x) {
    if (!P || !G || G.over) return false;
    const card = cardFrom(P, idx);
    const info = card ? channelInfo(card) : null;
    if (!info) return false;
    const X = info.x ? (x == null ? maxChannelX(P, info) : Math.max(0, Math.round(Number(x) || 0))) : 0;
    const cost = channelCost(P, info, X);
    const mana = toMana(cost);
    if (typeof canPay === 'function' && !canPay(P, mana, 0)) {
      if (!quiet && P === G.you && typeof toast === 'function') toast(T('rac.channelNo', { cost: cost }));
      return false;
    }
    if (typeof payMana === 'function' && !payMana(P, mana, 0)) return false;

    const name = nameOf(card);
    P.hand.splice(idx, 1);
    (P.gy = P.gy || []).push(card.name || name);

    if (!quiet) log(T('rac.channelDone', { c: name, eff: info.effect }), who(P));
    let done = false;
    try { done = resolveXChannel(P, info, X); } catch (e) {}
    if (!done) {
      let text = info.effect;
      if (info.x) text = text.replace(/\bX\b/g, String(X)).replace(/\bx\/x\b/gi, X + '/' + X);
      try { applySpell(P, Object.assign({}, card, { oracle: text, faces: [] }), name); } catch (e) {}
    }
    try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
    paint();
    return true;
  }

  /* Los dos canales con {X} no los resuelve el motor, así que van aquí. */
  function resolveXChannel(P, info, X) {
    if (!info.x) return false;
    if (/put x \+1\/\+1 counters? on target land you control/i.test(info.effect)) {
      const lands = ((P && P.bf) || []).filter(x => x && x.card && (x.card.land || /\bland\b/i.test(String(x.card.type || ''))));
      const land = lands.filter(x => !isCrea(x))[0] || lands[0];
      if (!land || X <= 0) return true;
      const base = land.card;
      land.card = Object.assign({}, base, {
        creature: true,
        land: true,
        colors: ['G'], ci: ['G'],
        type: String(base.type || 'Land') + ' Creature — Spirit'
      });
      land.pow = 0;
      land.tou = 0;
      if (typeof addCtr === 'function') addCtr(land, X);
      land.summoning = false;
      land.tempKw = (land.tempKw || []).concat(['haste']);
      log(T('rac.channelLand', { n: X, c: nameOf(land) }), who(P));
      return true;
    }
    if (/return x target nonlegendary cards? from your graveyard to your hand/i.test(info.effect)) {
      const pool = ((P && P.gy) || []).filter(nm => {
        let c = null;
        try { c = typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null; } catch (e) {}
        return !c || !/legendary/i.test(String(c.type || ''));
      });
      let n = 0;
      pool.slice(0, Math.max(0, X)).forEach(nm => {
        const i = P.gy.indexOf(nm);
        if (i < 0) return;
        P.gy.splice(i, 1);
        (P.hand = P.hand || []).push(nm);
        n++;
      });
      if (n) log(T('rac.channelBack', { n: n }), who(P));
      return true;
    }
    return false;
  }

  /* ============================================================
     2 · UNEARTH
     ============================================================ */
  function unearthCost(cardOrText) {
    const t = typeof cardOrText === 'string' ? cardOrText : enText(cardOrText);
    const m = t.match(/(?:^|\n)\s*unearth\s*((?:\{[^}]+\})+)/i);
    return m ? m[1] : null;
  }

  function inGy(P, name) {
    return ((P && P.gy) || []).some(n => low(n) === low(name));
  }

  function canUnearth(P, name) {
    if (!P || !G || G.over) return false;
    if (G.turn !== (P === G.you ? 'you' : 'ai')) return false;
    /* el turno de la IA no tiene fase principal marcada: le vale cualquier momento */
    if (P === G.you && G.phase !== 'main1' && G.phase !== 'main2') return false;
    if (!inGy(P, name)) return false;
    let card = null;
    try { card = typeof cardOfSafe === 'function' ? cardOfSafe(name) : null; } catch (e) { return false; }
    const cost = card ? unearthCost(card) : null;
    if (!cost) return false;
    try {
      const mana = toMana(cost);
      return typeof canPay === 'function' ? !!canPay(P, mana, 0) : true;
    } catch (e) { return false; }
  }

  function doUnearth(P, name, quiet) {
    if (!P || !G || G.over) return false;
    let card = null;
    try { card = typeof cardOfSafe === 'function' ? cardOfSafe(name) : null; } catch (e) { return false; }
    const cost = card ? unearthCost(card) : null;
    if (!cost) return false;
    if (G.turn !== (P === G.you ? 'you' : 'ai')) return false;
    if (P === G.you && G.phase !== 'main1' && G.phase !== 'main2') {
      if (!quiet && typeof toast === 'function') toast(T('rac.unearthGate'));
      return false;
    }
    const gi = (P.gy || []).findIndex(n => low(n) === low(name));
    if (gi < 0) return false;
    const mana = toMana(cost);
    if (typeof canPay === 'function' && !canPay(P, mana, 0)) {
      if (!quiet && P === G.you && typeof toast === 'function') toast(T('rac.unearthNo', { cost: cost }));
      return false;
    }
    if (typeof payMana === 'function' && !payMana(P, mana, 0)) return false;

    P.gy.splice(gi, 1);
    const perm = (typeof instantiate === 'function')
      ? instantiate(card.name || name, false, P.deck)
      : { id: Math.random(), name: card.name || name, card: card };
    if (!perm) return false;
    perm.summoning = false;
    perm.tempKw = (perm.tempKw || []).concat(['haste']);
    perm._unearth = true;
    (P.bf = P.bf || []).push(perm);
    UNEARTHED.push({ P: P, perm: perm });

    if (!quiet) log(T('rac.unearthDone', { c: nameOf(perm) }), P === G.you ? 'you' : 'ai');
    try { if (typeof applyTrigger === 'function') applyTrigger(P, perm, 'etb'); } catch (e) {}
    paint();
    return true;
  }

  /* lista de los permanentes desenterrados: «Exile it … if it would leave the battlefield» */
  const UNEARTHED = [];

  /* el destierro de Unearth corre al cerrar el turno de su dueño */
  function exileUnearth(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.slice().forEach(x => {
      if (!x || !x._unearth) return;
      const at = P.bf.indexOf(x);
      if (at < 0) return;
      P.bf.splice(at, 1);
      P.exile = P.exile || [];
      if (!x.token) P.exile.push(x.name || nameOf(x));
      log(T('rac.unearthExile', { c: nameOf(x) }), P === G.you ? 'you' : 'ai');
      for (let i = UNEARTHED.length - 1; i >= 0; i--) if (UNEARTHED[i].perm === x) UNEARTHED.splice(i, 1);
      n++;
    });
    if (n) {
      try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
      paint();
    }
    return n;
  }

  /* si el permanente desenterrado sale del campo por otra vía (muere, se
     sacrifica, vuelve a la mano), la carta se exilia igual. Se revisa en cada
     repintado y también al destruir. */
  function sweepUnearth() {
    let n = 0;
    for (let i = UNEARTHED.length - 1; i >= 0; i--) {
      const e = UNEARTHED[i];
      const P = e.P, perm = e.perm;
      if (!P || !perm) { UNEARTHED.splice(i, 1); continue; }
      if ((P.bf || []).indexOf(perm) >= 0) continue;
      UNEARTHED.splice(i, 1);
      if (perm.token) continue;
      const nm = perm.name || nameOf(perm);
      [P.gy, P.hand].forEach(zone => {
        if (!zone) return;
        for (let k = zone.length - 1; k >= 0; k--) {
          if (low(zone[k]) === low(nm)) { zone.splice(k, 1); break; }
        }
      });
      P.exile = P.exile || [];
      P.exile.push(nm);
      log(T('rac.unearthExile', { c: nm }), P === G.you ? 'you' : 'ai');
      n++;
    }
    return n;
  }

  if (typeof killPermanent === 'function') {
    const killBase = killPermanent;
    killPermanent = function (P, perm) {
      const r = killBase.apply(this, arguments);
      try { if (r) sweepUnearth(); } catch (e) {}
      return r;
    };
  }

  try {
    if (typeof window !== 'undefined' && Array.isArray(window.END_TURN_HOOKS)) {
      window.END_TURN_HOOKS.push(exileUnearth);
    }
  } catch (e) {}

  /* ============================================================
     2b · LA IA TAMBIÉN LAS USA
     ============================================================ */
  /* la IA rival o el piloto automático, en SU turno: antes solo G.ai */
  function aiPlays(P) {
    if (!P || !G || G.over) return false;
    if (P !== G.ai && !(G.auto && P === G.you)) return false;
    return G.turn === (P === G.you ? 'you' : 'ai');
  }

  function aiChannel(P) {
    if (!aiPlays(P)) return 0;
    let n = 0;
    for (let i = (P.hand || []).length - 1; i >= 0; i--) {
      const card = cardFrom(P, i);
      const info = card ? channelInfo(card) : null;
      if (!info) continue;
      /* solo si la carta no se puede lanzar por su coste normal */
      try {
        if (typeof costOf === 'function' && typeof canPay === 'function' && canPay(P, costOf(card), 0)) continue;
      } catch (e) {}
      const x = info.x ? Math.min(2, maxChannelX(P, info)) : 0;
      if (doChannel(P, i, true, x)) n++;
    }
    return n;
  }

  function aiUnearth(P) {
    if (!aiPlays(P)) return 0;
    const pool = ((P.gy) || []).filter(nm => canUnearth(P, nm));
    if (!pool.length) return 0;
    pool.sort((a, b) => {
      let ca = 0, cb = 0;
      try { ca = (cardOfSafe(a) || {}).cmc || 0; cb = (cardOfSafe(b) || {}).cmc || 0; } catch (e) {}
      return cb - ca;
    });
    return doUnearth(P, pool[0], true) ? 1 : 0;
  }

  /* ============================================================
     3 · BOTONES
     ============================================================ */
  function makeBtn(cls, label, title, fn) {
    const b = document.createElement('button');
    b.className = cls;
    b.type = 'button';
    b.textContent = label;
    b.title = title;
    b.style.cssText = 'position:absolute;right:3px;bottom:3px;z-index:8;min-width:18px;height:18px;' +
      'padding:0 4px;border-radius:6px;border:1px solid #e2e8ff;background:#b9c7f5;color:#0a1024;' +
      'font:600 11px/1 system-ui,sans-serif;cursor:pointer;';
    b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); try { fn(); } catch (e) {} };
    return b;
  }

  function paintHand() {
    const box = typeof document !== 'undefined' ? document.getElementById('jYouHand') : null;
    if (!box || !G || !G.you) return;
    Array.prototype.forEach.call(box.querySelectorAll('.hcard'), el => {
      const idx = +el.dataset.hand;
      const card = cardFrom(G.you, idx);
      const info = card ? channelInfo(card) : null;
      const old = el.querySelector('.rac-ch');
      if (!info) { if (old) old.remove(); return; }
      if (old) { old.title = T('rac.channelTitle', { cost: info.cost, eff: info.effect }); return; }
      const b = makeBtn('rac-ch', T('rac.channel'), T('rac.channelTitle', { cost: info.cost, eff: info.effect }),
        () => doChannel(G.you, idx, false));
      el.appendChild(b);
    });
  }

  function paintGyPile() {
    const box = typeof document !== 'undefined' ? document.getElementById('jPileView') : null;
    if (!box || !G || !G.you || !box.classList.contains('on')) return;
    Array.prototype.forEach.call(box.querySelectorAll('.bcard[data-nm]'), el => {
      const nm = el.dataset.nm;
      if (!nm || el.querySelector('.rac-un')) return;
      if (!canUnearth(G.you, nm)) {
        const old = el.querySelector('.rac-un');
        if (old) old.remove();
        return;
      }
      let card = null;
      try { card = cardOfSafe(nm); } catch (e) {}
      const cost = card ? unearthCost(card) : null;
      const b = makeBtn('rac-un', T('rac.unearth'), T('rac.unearthTitle', { cost: cost }),
        () => { box.classList.remove('on'); doUnearth(G.you, nm, false); });
      el.appendChild(b);
    });
  }

  if (typeof document !== 'undefined' && typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      try { sweepUnearth(); } catch (e) {}
      const r = rbBase.apply(this, arguments);
      try { paintHand(); paintGyPile(); } catch (e) {}
      return r;
    };
  }
  if (typeof document !== 'undefined' && typeof showPile === 'function') {
    const spBase = showPile;
    showPile = function (title, names, owner) {
      const r = spBase.apply(this, arguments);
      try { if (owner === 'you') paintGyPile(); } catch (e) {}
      return r;
    };
  }

  /* el turno de la IA pasa por `aiCast`: antes de lanzar, usa sus habilidades */
  if (typeof aiCast === 'function') {
    const castBase = aiCast;
    aiCast = async function (P, max) {
      try { if (P && (P === G.ai || (G.auto && P === G.you))) { aiUnearth(P); aiChannel(P); } } catch (e) {}
      return castBase.apply(this, arguments);
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.ACTIVATE = {
    version: VERSION, channelInfo, channelCost, maxChannelX, canChannel, doChannel, resolveXChannel,
    unearthCost, canUnearth, doUnearth, exileUnearth, sweepUnearth, aiChannel, aiUnearth
  };
})();
