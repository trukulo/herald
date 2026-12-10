/* ============================================================
   rules-sets 4 · quinta tanda de mecánicas de sets modernos
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-targets`:

     1. Impending (DSK): coste alternativo. El permanente entra con
        contadores de tiempo y no es criatura hasta que se quita el
        último, al empezar tu paso final.
     2. Offspring (BLB): coste adicional. Si se paga, al entrar la
        criatura crea una ficha 1/1 que es una copia de ella.
     3. Gift (BLB): al lanzar se promete el regalo a un rival; se
        entrega y las frases «if it was gifted» valen.
     4. Plot (OTJ): pagas el coste de trama y la carta va al exilio;
        en un turno posterior se puede lanzar gratis (a velocidad de
        conjuro). Botón en la mano y en el exilio.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Impending solo se usa si el coste normal no se puede pagar;
       si se puede, se lanza normal.
     - Offspring se paga siempre que haya maná para el coste
       adicional.
     - Gift se promete siempre (el regalo va al rival).
     - La IA no trama cartas.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 4';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = x => String((x && x.card && (x.card.en || x.card.oracle || x.card.oracle_en)) || (x && (x.en || x.oracle)) || '');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const foeOf = P => (P === G.you ? G.ai : G.you);
  const refresh = () => { try { renderBoard(); } catch (e) {} };

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs4.impending': 'Embate: {c} entra con {n} contadores de tiempo y no es criatura.',
        'rs4.impendingTick': '{c}: se quita un contador de tiempo ({n} quedan).',
        'rs4.impendingDone': '{c} es una criatura.',
        'rs4.offspring': 'Prole: {c} crea una ficha 1/1 copia de sí misma.',
        'rs4.gift': '{c} regala {g} al rival.',
        'rs4.plot': 'Tramar {c} por {cost}: va al exilio.',
        'rs4.plotCast': '{c} se lanza gratis desde el exilio.',
        'rs4.plotNoMana': 'No puedes pagar el coste de trama de {c}.',
        'rs4.plotBtn': 'Tramar',
        'rs4.plotCastBtn': 'Lanzar gratis',
        'rs4.incubate': 'Incubar {n}: ficha Incubadora con {n} contadores +1/+1.',
        'rs4.incubator': 'Incubar {2}: la Incubadora se convierte en criatura Phyrexian 0/0.',
        'rs4.incubatorNo': 'No puedes pagar {2} para incubar.'
      });
      Object.assign(I18N.en, {
        'rs4.impending': 'Impending: {c} enters with {n} time counters and is not a creature.',
        'rs4.impendingTick': '{c}: remove a time counter ({n} left).',
        'rs4.impendingDone': '{c} is a creature.',
        'rs4.offspring': 'Offspring: {c} creates a 1/1 token that is a copy of it.',
        'rs4.gift': '{c} gives {g} to the opponent.',
        'rs4.plot': 'Plot {c} for {cost}: it goes to exile.',
        'rs4.plotCast': '{c} is cast for free from exile.',
        'rs4.plotNoMana': 'You cannot pay the plot cost of {c}.',
        'rs4.plotBtn': 'Plot',
        'rs4.plotCastBtn': 'Cast for free',
        'rs4.incubate': 'Incubate {n}: an Incubator token with {n} +1/+1 counters.',
        'rs4.incubator': 'Incubate {2}: the Incubator becomes a 0/0 Phyrexian creature.',
        'rs4.incubatorNo': 'You cannot pay {2} to incubate.'
      });
      Object.assign(I18N.fr, {
        'rs4.impending': 'Imminence : {c} arrive avec {n} marqueurs de temps et n’est pas une créature.',
        'rs4.impendingTick': '{c} : retirez un marqueur de temps ({n} restants).',
        'rs4.impendingDone': '{c} est une créature.',
        'rs4.offspring': 'Progéniture : {c} crée un jeton 1/1 copie de lui-même.',
        'rs4.gift': '{c} offre {g} à l’adversaire.',
        'rs4.plot': 'Intrigue {c} pour {cost} : part en exil.',
        'rs4.plotCast': '{c} est lancée gratuitement depuis l’exil.',
        'rs4.plotNoMana': 'Vous ne pouvez pas payer le coût d’intrigue de {c}.',
        'rs4.plotBtn': 'Intrigue',
        'rs4.plotCastBtn': 'Lancer gratuit',
        'rs4.incubate': 'Incuber {n} : jeton Incubateur avec {n} marqueurs +1/+1.',
        'rs4.incubator': 'Incuber {2} : l’Incubateur devient une créature phyrexiane 0/0.',
        'rs4.incubatorNo': 'Vous ne pouvez pas payer {2} pour incuber.'
      });
    }
  } catch (e) {}

  const POS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const numOf = w => {
    const s = low(w);
    if (/^\d+$/.test(s)) return Number(s);
    return POS[s] == null ? null : POS[s];
  };

  /* ============================================================
     1 · IMPENDING
     ============================================================ */
  function impendingInfo(card) {
    const m = txtOf(card).match(/\bimpending\s+(\d+)\s*[—–-]\s*((?:\{[^}]*\})+)/i);
    if (!m) return null;
    return { n: Number(m[1]), cost: m[2] };
  }

  function stripImpending(text) {
    return String(text || '')
      .replace(/\bimpending\s+\d+\s*[—–-]\s*(?:\{[^}]*\})+\s*\([^)]*\)/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /* el permanente entra con sus contadores y deja de ser criatura */
  function impendingEnter(P, perm, n) {
    if (!P || !perm || !perm.card) return 0;
    const count = Math.max(0, Number(n) || 0);
    if (!count) return 0;
    perm._impending = count;
    perm._impendingType = perm.card.type || '';
    const type = String(perm.card.type || '').replace(/^\s*creature\s*/i, '').replace(/^—\s*/, '').trim();
    perm.card = Object.assign({}, perm.card, {
      type, creature: false, oracle: stripImpending(perm.card.oracle || perm.card.en || '')
    });
    perm.summoning = false;
    log(T('rs4.impending', { c: nameOf(perm), n: count }), who(P));
    return count;
  }

  /* empieza tu paso final: se quita un contador de tiempo */
  function tickImpending(P) {
    let n = 0;
    (((P && P.bf) || [])).forEach(x => {
      if (!x || !x.card || !x._impending) return;
      x._impending -= 1;
      if (x._impending > 0) {
        log(T('rs4.impendingTick', { c: nameOf(x), n: x._impending }), who(P));
      } else {
        delete x._impending;
        x.card = Object.assign({}, x.card, {
          type: x._impendingType || x.card.type || 'Creature',
          creature: true
        });
        delete x._impendingType;
        x.summoning = true;
        log(T('rs4.impendingDone', { c: nameOf(x) }), who(P));
        n++;
      }
    });
    return n;
  }

  /* el final de turno llega por la cadena del puente (endStepTriggers es interno) */
  if (Array.isArray(window.END_TURN_HOOKS)) {
    window.END_TURN_HOOKS.push(P => { try { if (tickImpending(P)) refresh(); } catch (e) {} });
  } else if (typeof endStepTriggers === 'function') {
    const end4Base = endStepTriggers;
    endStepTriggers = function (P) {
      const r = end4Base.apply(this, arguments);
      try { if (tickImpending(P)) refresh(); } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     2 · OFFSPRING
     ============================================================ */
  function offspringInfo(card) {
    const m = txtOf(card).match(/\boffspring\s*((?:\{[^}]*\})+)/i);
    return m ? { cost: m[1] } : null;
  }

  function stripOffspring(text) {
    return String(text || '')
      .replace(/\boffspring\s*(?:\{[^}]*\})+\s*\([^)]*\)/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /* ficha 1/1 copia de la criatura */
  function offspringToken(P, perm) {
    if (!P || !perm || !perm.card) return null;
    const c = perm.card;
    const tok = {
      id: (G._rs4id = (G._rs4id || 100000) + 1),
      name: (c.name || 'Token') + ' (offspring)',
      card: Object.assign({}, c, {
        name: (c.name || 'Token') + ' (offspring)',
        token: true, creature: true, land: false,
        oracle: stripOffspring(c.oracle || c.en || ''),
        pow: 1, tou: 1
      }),
      tapped: false, dmg: 0, summoning: true, token: true,
      pow: 1, tou: 1, a: 0, b: 0, ctr: 0, mctr: 0, attached: null, _offspring: true
    };
    (P.bf = P.bf || []).push(tok);
    log(T('rs4.offspring', { c: nameOf(perm) }), who(P));
    return tok;
  }

  /* ============================================================
     3 · GIFT
     ============================================================ */
  function giftInfo(card) {
    const m = txtOf(card).match(/\bgift (a|an) ([a-z ]+?)(?=[\.\n,(]|\s+to an opponent|$)/i);
    if (!m) return null;
    const words = low(m[2]).trim().split(/\s+/);
    const tapped = words.indexOf('tapped') >= 0;
    const rest = words.filter(w => w !== 'tapped').join(' ');
    if (/^cards?$/.test(rest)) return { kind: 'card', tapped };
    if (/^(food|treasure|clue|blood|gold|powerstone)$/.test(rest)) return { kind: 'token', name: rest, tapped };
    if (rest) return { kind: 'creature', name: rest, tapped };
    return null;
  }

  /* el regalo va al rival */
  function giveGift(P, card) {
    const info = giftInfo(card);
    if (!info || !P) return null;
    const foe = foeOf(P);
    if (!foe) return null;
    let what = '';
    if (info.kind === 'card') {
      if ((foe.lib || []).length) { foe.hand.push(foe.lib.shift()); what = 'a card'; }
    } else if (typeof spawnToken === 'function') {
      const name = info.name.replace(/\b\w/g, ch => ch.toUpperCase());
      const crea = info.kind === 'creature';
      const tok = spawnToken(foe, {
        name, creature: crea, cols: [], pt: crea ? { p: 1, t: 1 } : null,
        kw: [], tapped: !!info.tapped
      });
      what = (info.tapped ? 'a tapped ' : 'a ') + name;
      if (!tok) what = '';
    }
    if (what) log(T('rs4.gift', { c: nameOf(card), g: what }), who(P));
    return what || null;
  }

  /* ============================================================
     3b · INCUBATE (MOM)
     ============================================================ */
  function incubate(P, n) {
    const count = Math.max(0, Number(n) || 0);
    if (!P || !count) return null;
    const card = {
      name: 'Incubator', type: 'Artifact — Incubator', oracle: '', en: '',
      mana: '', cmc: 0, colors: [], kw: [], pow: 0, tou: 0,
      creature: false, land: false, token: true
    };
    const perm = {
      id: (G._rs4id = (G._rs4id || 100000) + 1), name: 'Incubator', card,
      tapped: false, dmg: 0, summoning: false, token: true,
      pow: 0, tou: 0, a: 0, b: 0, ctr: count, mctr: 0, attached: null, _incubator: true
    };
    (P.bf = P.bf || []).push(perm);
    log(T('rs4.incubate', { n: count }), who(P));
    refresh();
    return perm;
  }

  /* {2}: la Incubadora pasa a criatura 0/0 Phyrexian (conserva contadores) */
  function incubatorTransform(P, perm) {
    if (!P || !perm || !perm._incubator) return false;
    const cost = (typeof costOf === 'function') ? costOf({ mana: '{2}' }) : {};
    if (typeof canPay === 'function' && !canPay(P, cost, 0)) {
      if (P === G.you && typeof toast === 'function') toast(T('rs4.incubatorNo'));
      return false;
    }
    try { if (typeof payMana === 'function' && !payMana(P, cost, 0)) return false; } catch (e) {}
    perm._incubator = false;
    perm._phyrexian = true;
    perm.card = Object.assign({}, perm.card, { type: 'Creature — Phyrexian', creature: true, token: true });
    perm.summoning = true;
    log(T('rs4.incubator'), who(P));
    refresh();
    return true;
  }

  /* «if it was gifted» se cumple siempre: se quita la condición.
     Además, cada «Incubate N» del texto crea su ficha. */
  if (typeof applySpell === 'function') {
    const spell4Base = applySpell;
    applySpell = function (P, card, name) {
      let c = card;
      if (c && /\bgift (?:a|an)\b/i.test(txtOf(c))) {
        const text = String(c.oracle || c.en || '')
          .replace(/,?\s*if (?:it|this spell|this permanent|this creature) was gifted/gi, '')
          .replace(/,?\s*if this was gifted/gi, '');
        c = Object.assign({}, c, { oracle: text });
      }
      const args = [].slice.call(arguments);
      args[1] = c;
      const r = spell4Base.apply(this, args);
      try {
        if (c && P && P.bf) {
          const flat = String(c.oracle || c.en || '').replace(/\([^)]*\)/g, ' ');
          const found = flat.match(/\bincubate (\d+)\b/gi) || [];
          found.forEach(s => {
            const n = Number((s.match(/(\d+)/) || [])[1]);
            if (n > 0) incubate(P, n);
          });
        }
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     4 · PLOT
     ============================================================ */
  function plotInfo(card) {
    const m = txtOf(card).match(/\bplot ((?:\{[^}]*\})+)/i);
    return m ? { cost: m[1] } : null;
  }

  function stripPlot(text) {
    return String(text || '')
      .replace(/\bplot\s*(?:\{[^}]*\})+\s*\([^)]*\)/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function plottedList(P) {
    if (!P) return [];
    if (!Array.isArray(P._plotted)) P._plotted = [];
    return P._plotted;
  }

  function plotReady(P, name) {
    const e = plottedList(P).find(x => x.name === low(name));
    return !!(e && ((G.turnNo || 0) > (e.turn || 0)));
  }

  /* pagar la trama y exiliar la carta de la mano */
  function plotCard(P, idx, name) {
    if (!P || !G || G.over) return false;
    /* es una acción a velocidad de conjuro: solo en tu turno y en tu fase principal */
    if (P === G.you && !(G.turn === 'you' && (G.phase === 'main1' || G.phase === 'main2'))) return false;
    const nm = name || (P.hand || [])[idx];
    if (nm == null) return false;
    const i = (P.hand || []).findIndex(n => low(n) === low(nm));
    if (i < 0) return false;
    let card = null;
    try { card = cardOfSafe(nm); } catch (e) { card = null; }
    const info = plotInfo(card);
    if (!info) return false;
    let cost = {};
    try { cost = costOf(Object.assign({}, card, { mana: info.cost })); } catch (e) { cost = {}; }
    if (typeof canPay === 'function' && !canPay(P, cost, 0)) {
      if (P === G.you && typeof toast === 'function') toast(T('rs4.plotNoMana', { c: nameOf(card) }));
      return false;
    }
    try { if (typeof payMana === 'function' && !payMana(P, cost, 0)) return false; } catch (e) {}
    P.hand.splice(i, 1);
    (P.exile = P.exile || []).push(nm);
    plottedList(P).push({ name: low(nm), turn: G.turnNo || 0 });
    log(T('rs4.plot', { c: nameOf(card), cost: info.cost }), who(P));
    refresh();
    return true;
  }

  /* lanzar gratis desde el exilio, solo en un turno posterior */
  function plotCast(P, name) {
    if (!P || !G || G.over) return false;
    const list = plottedList(P);
    const i = list.findIndex(x => x.name === low(name));
    if (i < 0) return false;
    if (!plotReady(P, name)) return false;
    if (P === G.you && !(G.turn === 'you' && (G.phase === 'main1' || G.phase === 'main2'))) return false;
    let card = null;
    try { card = cardOfSafe(name); } catch (e) { card = null; }
    if (!card) return false;
    const ei = (P.exile || []).findIndex(n => low(n) === low(name));
    if (ei < 0) return false;
    const clean = stripPlot(txtOf(card));
    let perm = null;
    const isPerm = (typeof isPermanentCard === 'function') ? isPermanentCard(card) : !!card.creature;
    if (isPerm) {
      try { perm = instantiate(card.name, false, P.deck); } catch (e) { perm = null; }
      /* si el permanente no se puede crear, la carta se queda en el exilio */
      if (!perm) return false;
      perm.card = Object.assign({}, perm.card || card, { oracle: clean });
      perm.summoning = !(typeof hasKw === 'function' && hasKw(perm, 'haste'));
      (P.bf = P.bf || []).push(perm);
    }
    P.exile.splice(ei, 1);
    list.splice(i, 1);
    if (perm) {
      try { if (typeof applyTrigger === 'function') applyTrigger(P, perm, 'etb'); } catch (e) {}
    } else {
      try { applySpell(P, Object.assign({}, card, { oracle: clean, faces: [] }), nameOf(card)); } catch (e) {}
    }
    log(T('rs4.plotCast', { c: nameOf(card) }), who(P));
    refresh();
    return true;
  }

  /* ---------- interfaz: botón en la mano y en el exilio ---------- */
  function badge(cls, text, title, onClick) {
    const b = document.createElement('button');
    b.className = cls; b.type = 'button'; b.textContent = text; b.title = title;
    b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); onClick(); };
    return b;
  }

  function paintIncubator() {
    if (typeof document === 'undefined' || !G.you) return;
    const zone = document.getElementById('jYouBf');
    if (!zone) return;
    const open = G.turn === 'you' && !G.over && (G.phase === 'main1' || G.phase === 'main2');
    zone.querySelectorAll('.bcard[data-perm]').forEach(el => {
      const perm = (G.you.bf || []).find(x => x.id === +el.dataset.perm);
      let b = el.querySelector('.rs4-inc');
      if (perm && perm._incubator && open) {
        if (!b) {
          b = badge('rs4-inc', '▲', T('rs4.incubator'), () => incubatorTransform(G.you, perm));
          el.appendChild(b);
        }
      } else if (b) b.remove();
    });
  }

  function paintPlotHand() {
    if (typeof document === 'undefined' || !G.you) return;
    const box = document.getElementById('jYouHand');
    if (!box) return;
    const open = G.turn === 'you' && !G.over && (G.phase === 'main1' || G.phase === 'main2');
    box.querySelectorAll('.hcard').forEach(el => {
      const nm = el.dataset.nm;
      let card = null;
      try { card = nm ? cardOfSafe(nm) : null; } catch (e) { card = null; }
      const info = card ? plotInfo(card) : null;
      let b = el.querySelector('.rs4-plot');
      if (info && open) {
        if (!b) {
          const idx = +el.dataset.hand;
          b = badge('rs4-plot', T('rs4.plotBtn'), T('rs4.plotBtn') + ' · ' + info.cost, () => plotCard(G.you, idx, nm));
          el.appendChild(b);
        }
        b.title = T('rs4.plotBtn') + ' · ' + info.cost;
      } else if (b) b.remove();
    });
  }

  if (typeof renderBoard === 'function') {
    const rb4Base = renderBoard;
    renderBoard = function () {
      const r = rb4Base.apply(this, arguments);
      try { paintPlotHand(); } catch (e) {}
      try { paintIncubator(); } catch (e) {}
      return r;
    };
  }

  if (typeof showPile === 'function') {
    const pile4Base = showPile;
    showPile = function (title, names, owner) {
      const r = pile4Base.apply(this, arguments);
      try {
        if (!G.you || !names || names !== G.you.exile) return r;
        if (typeof document === 'undefined') return r;
        const box = document.getElementById('jPileView');
        if (!box) return r;
        box.querySelectorAll('.bcard[data-nm]').forEach(el => {
          const nm = el.dataset.nm;
          if (!plottedList(G.you).some(x => x.name === low(nm))) return;
          if (el.querySelector('.rs4-cast')) return;
          const b = badge('rs4-cast', '▶', T('rs4.plotCastBtn'), () => {
            box.classList.remove('on');
            plotCast(G.you, nm);
          });
          el.appendChild(b);
        });
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     ENGANCHE DE LANZAMIENTO
     ============================================================ */
  if (typeof playFromHand === 'function') {
    const play4Base = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      if (asCommander) return play4Base.apply(this, arguments);
      const nm = P && P.hand ? P.hand[idx] : null;
      let c = null;
      try { c = nm != null ? cardOfSafe(nm) : null; } catch (e) { c = null; }
      if (!c) return play4Base.apply(this, arguments);

      /* --- impending: coste alternativo si el normal no se paga --- */
      const imp = impendingInfo(c);
      if (imp) {
        let normalOk = true, altOk = true;
        try {
          normalOk = typeof canPay !== 'function' || canPay(P, costOf(c), 0);
          altOk = typeof canPay !== 'function' || canPay(P, costOf(Object.assign({}, c, { mana: imp.cost })), 0);
        } catch (e) { normalOk = true; altOk = true; }
        if (altOk && !normalOk) {
          const ids = {};
          ((P.bf || [])).forEach(x => { ids[x.id] = true; });
          const had = c.mana;
          let ok = false;
          try {
            c.mana = imp.cost;
            ok = play4Base.apply(this, arguments);
          } finally { c.mana = had; }
          if (ok) {
            const perm = ((P.bf || [])).find(x => !ids[x.id] && x.card && low(x.card.name) === low(c.name));
            if (perm) { impendingEnter(P, perm, imp.n); try { renderBoard(); } catch (e) {} }
          }
          return ok;
        }
      }

      /* --- offspring: coste adicional, ficha 1/1 --- */
      const off = offspringInfo(c);
      if (off && P && (P === G.you || P === G.ai)) {
        let pay = false;
        try {
          const both = costOf(Object.assign({}, c, { mana: String(c.mana || '') + off.cost }));
          pay = typeof canPay === 'function' && canPay(P, both, 0);
        } catch (e) { pay = false; }
        if (pay) {
          const ids = {};
          ((P.bf || [])).forEach(x => { ids[x.id] = true; });
          const had = c.mana;
          let ok = false;
          try {
            c.mana = String(had || '') + off.cost;
            ok = play4Base.apply(this, arguments);
          } finally { c.mana = had; }
          if (!ok) return false;
          const perm = ((P.bf || [])).find(x => !ids[x.id] && x.card && low(x.card.name) === low(c.name));
          if (perm) {
            perm._offspring = true;
            perm.card = Object.assign({}, perm.card, { oracle: stripOffspring(perm.card.oracle || '') });
            offspringToken(P, perm);
            try { renderBoard(); } catch (e) {}
          }
          return true;
        }
      }

      /* --- gift: se promete siempre --- */
      const gift = giftInfo(c);
      const ids = {};
      ((P.bf || [])).forEach(x => { ids[x.id] = true; });
      const r = play4Base.apply(this, arguments);
      if (r && gift) {
        try {
          const perm = ((P.bf || [])).find(x => !ids[x.id] && x.card && low(x.card.name) === low(c.name));
          if (perm) perm._gifted = true;
          giveGift(P, c);
          try { renderBoard(); } catch (e) {}
        } catch (e) {}
      }
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_SETS4 = {
    version: VERSION,
    impendingInfo, stripImpending, impendingEnter, tickImpending,
    offspringInfo, stripOffspring, offspringToken,
    giftInfo, giveGift,
    plotInfo, stripPlot, plottedList, plotReady, plotCard, plotCast, paintPlotHand,
    incubate, incubatorTransform,
    applySpellWrapped: applySpell
  };
})();
