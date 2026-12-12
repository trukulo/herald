/* ============================================================
   rules-poison · habilidades con veneno (ONE)
   ------------------------------------------------------------
   Cuatro cartas piden «Activate only if an opponent has three or
   more poison counters» y el motor no las ofrecía. Esta capa les
   pone una insignia «☣» en la carta y las resuelve:

     · Chittering Skitterling — sacrificar un artefacto o criatura:
       robar una carta. Solo una vez cada turno.
     · Sinew Dancer — {3}{W}, {T}: girar una criatura; y la versión
       Corrupted {W}, {T} con la misma condición.
     · The Seedcore — {T}: una criatura 1/1 objetivo gets +2/+1
       hasta el final del turno.
     · Fleshless Gladiator — desde el cementerio, {2}{B}: vuelve al
       campo girada y pierdes 1 vida.

   Solo el jugador. No toca reglas del motor: paga maná con las
   funciones del juego y usa el selector de cartas de `RULES`.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof renderBoard !== 'function') return;

  const VERSION = 'rules-poison 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const paint = () => { try { renderBoard(); } catch (e) {} };
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));
  const poisonOf = P => (P && Number(P.poison)) || 0;
  const corrupted = P => (window.PHYREXIAN && typeof window.PHYREXIAN.corrupted === 'function'
    ? window.PHYREXIAN.corrupted(P)
    : poisonOf(P === G.you ? G.ai : G.you) >= 3);
  const turnNo = () => (G && G.turnNo) || 0;

  const CARD = {
    skit: 'chittering skitterling',
    dancer: 'sinew dancer',
    seed: 'the seedcore',
    glad: 'fleshless gladiator'
  };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'psn.abil': 'Habilidad con veneno',
        'psn.skit': 'Sacrificar un artefacto o criatura: robar una carta (una vez por turno)',
        'psn.dancer3': '{3}{W}, {T}: girar una criatura',
        'psn.dancer1': '{W}, {T}: girar una criatura (Corrupted)',
        'psn.seed': '{T}: una criatura 1/1 objetivo gets +2/+1 hasta el final del turno',
        'psn.sacPick': '¿Qué sacrificas?',
        'psn.tapPick': '¿Qué criatura giras?',
        'psn.buffPick': '¿Qué criatura 1/1 recibe +2/+1?',
        'psn.skitDone': 'Víctima del veneno: sacrificas {c} y robas una carta.',
        'psn.tap': 'Sinew Dancer gira {c}.',
        'psn.buff': 'The Seedcore da +2/+1 a {c}.',
        'psn.glad': 'Fleshless Gladiator vuelve al campo girado; pierdes 1 vida.',
        'psn.gladGy': '{2}{B}: volver al campo girado y perder 1 vida'
      });
      Object.assign(I18N.en, {
        'psn.abil': 'Poison ability',
        'psn.skit': 'Sacrifice an artifact or creature: draw a card (once each turn)',
        'psn.dancer3': '{3}{W}, {T}: tap a creature',
        'psn.dancer1': '{W}, {T}: tap a creature (Corrupted)',
        'psn.seed': '{T}: target 1/1 creature gets +2/+1 until end of turn',
        'psn.sacPick': 'What do you sacrifice?',
        'psn.tapPick': 'Which creature do you tap?',
        'psn.buffPick': 'Which 1/1 creature gets +2/+1?',
        'psn.skitDone': 'Poison victim: you sacrifice {c} and draw a card.',
        'psn.tap': 'Sinew Dancer taps {c}.',
        'psn.buff': 'The Seedcore gives +2/+1 to {c}.',
        'psn.glad': 'Fleshless Gladiator returns tapped; you lose 1 life.',
        'psn.gladGy': '{2}{B}: return tapped and lose 1 life'
      });
      Object.assign(I18N.fr, {
        'psn.abil': 'Capacité poison',
        'psn.skit': 'Sacrifier un artefact ou une créature : piocher une carte (une fois par tour)',
        'psn.dancer3': '{3}{W}, {T} : engager une créature',
        'psn.dancer1': '{W}, {T} : engager une créature (Corrupted)',
        'psn.seed': '{T} : une créature 1/1 ciblée gagne +2/+1 jusqu’à la fin du tour',
        'psn.sacPick': 'Que sacrifies-tu ?',
        'psn.tapPick': 'Quelle créature engages-tu ?',
        'psn.buffPick': 'Quelle créature 1/1 reçoit +2/+1 ?',
        'psn.skitDone': 'Victime du poison : tu sacrifies {c} et pioches une carte.',
        'psn.tap': 'Sinew Dancer engage {c}.',
        'psn.buff': 'The Seedcore donne +2/+1 à {c}.',
        'psn.glad': 'Fleshless Gladiator revient engagé ; tu perds 1 point de vie.',
        'psn.gladGy': '{2}{B} : revenir engagé et perdre 1 point de vie'
      });
    }
  } catch (e) {}

  const picker = () => (window.RULES && typeof window.RULES.picker === 'function' ? window.RULES.picker : null);
  const imgOf = c => { try { return typeof cardImg === 'function' ? cardImg(c) : ''; } catch (e) { return ''; } };
  const canPayFor = (P, mana) => {
    try {
      return !mana || (typeof canPay === 'function' && typeof costOf === 'function' && !!canPay(P, costOf({ mana }), 0));
    } catch (e) { return false; }
  };
  const payFor = (P, mana) => {
    try {
      return !mana || (typeof payMana === 'function' && typeof costOf === 'function' && !!payMana(P, costOf({ mana }), 0));
    } catch (e) { return false; }
  };

  function keyOf(perm) {
    if (!perm || !perm.card) return '';
    const nm = low(perm.card.name);
    if (nm === CARD.skit) return 'skit';
    if (nm === CARD.dancer) return 'dancer';
    if (nm === CARD.seed) return 'seed';
    return '';
  }

  function abilList(P, perm) {
    const k = keyOf(perm);
    if (!k || !corrupted(P)) return [];
    if (k === 'skit') {
      const pool = (P.bf || []).filter(x => x && x.card && (isCrea(x) || /artifact/i.test(String(x.card.type || ''))));
      return [{ key: 'skit', cost: '—', eff: T('psn.skit'), mana: '', tap: false, ok: pool.length > 0 }];
    }
    if (k === 'dancer') {
      const pool = [].concat((G.you && G.you.bf) || [], (G.ai && G.ai.bf) || []).filter(isCrea);
      return [
        { key: 'dancer3', cost: '{3}{W}', eff: T('psn.dancer3'), mana: '{3}{W}', tap: true, ok: pool.length > 0 },
        { key: 'dancer1', cost: '{W}', eff: T('psn.dancer1'), mana: '{W}', tap: true, ok: pool.length > 0 }
      ];
    }
    const pool = [].concat((G.you && G.you.bf) || [], (G.ai && G.ai.bf) || []).filter(x => isCrea(x) && pwOf(x) === 1 && thOf(x) === 1);
    return [{ key: 'seed', cost: '{T}', eff: T('psn.seed'), mana: '', tap: true, ok: pool.length > 0 }];
  }

  function canDo(P, perm, a) {
    if (!P || !perm || !perm.card || !G || G.over) return false;
    if (P === G.you && G.turn !== 'you') return false;
    if (a.tap && (perm.tapped || (isCrea(perm) && perm.summoning))) return false;
    if (!a.ok) return false;
    if (!canPayFor(P, a.mana)) return false;
    if (a.key === 'skit' && perm._skitTurn === turnNo()) return false;
    return true;
  }

  function creatures() {
    return [].concat((G.you && G.you.bf) || [], (G.ai && G.ai.bf) || []).filter(isCrea);
  }

  function choose(title, list, cb) {
    const p = picker();
    if (!p) { if (list[0]) cb(list[0]); return; }
    p(title, '', list.map(x => ({
      label: nameOf(x) + ' · ' + (pwOf(x) + '/' + thOf(x)),
      tip: nameOf(x),
      dis: false
    })), i => { if (i >= 0 && list[i]) cb(list[i]); }, null, imgOf(list[0] && list[0].card));
  }

  function activate(P, perm, key) {
    const k = keyOf(perm);
    if (!k || !corrupted(P)) return false;
    if ((k === 'skit' && key !== 'skit') || (k === 'dancer' && key !== 'dancer3' && key !== 'dancer1') || (k === 'seed' && key !== 'seed')) return false;
    if (k === 'skit' && perm._skitTurn === turnNo()) return false;
    if (k === 'dancer' && perm.tapped) return false;
    if (k === 'seed' && perm.tapped) return false;

    if (k === 'skit') {
      const pool = (P.bf || []).filter(x => x && x.card && (isCrea(x) || /artifact/i.test(String(x.card.type || ''))));
      if (!pool.length) return false;
      choose(T('psn.sacPick'), pool, target => {
        if (perm._skitTurn === turnNo()) return;
        let gone = false;
        try { gone = !!(window.RULES && window.RULES.sacrifice && window.RULES.sacrifice(P, target)); } catch (e) {}
        if (!gone) return;
        perm._skitTurn = turnNo();
        try { if (typeof draw === 'function') draw(P, 1); } catch (e) {}
        log(T('psn.skitDone', { c: nameOf(target) }), who(P));
        paint();
      });
      return true;
    }

    if (k === 'dancer') {
      const mana = key === 'dancer1' ? '{W}' : '{3}{W}';
      if (!canPayFor(P, mana)) return false;
      choose(T('psn.tapPick'), creatures(), target => {
        if (perm.tapped) return;
        if (!payFor(P, mana)) return;
        perm.tapped = true;
        target.tapped = true;
        log(T('psn.tap', { c: nameOf(target) }), who(P));
        paint();
      });
      return true;
    }

    /* The Seedcore */
    if (perm.tapped) return false;
    const pool = creatures().filter(x => pwOf(x) === 1 && thOf(x) === 1);
    if (!pool.length) return false;
    choose(T('psn.buffPick'), pool, target => {
      if (perm.tapped) return;
      perm.tapped = true;
      target.a = (target.a || 0) + 2;
      target.b = (target.b || 0) + 1;
      target.tempBoostP = (target.tempBoostP || 0) + 2;
      target.tempBoostT = (target.tempBoostT || 0) + 1;
      log(T('psn.buff', { c: nameOf(target) }), who(P));
      paint();
    });
    return true;
  }

  /* ---------- insignia «☣» en tus cartas ---------- */
  function paintBadges() {
    if (typeof document === 'undefined' || !G || !G.you) return;
    const zone = document.getElementById('jYouBf');
    if (!zone) return;
    zone.querySelectorAll('.bcard[data-perm]').forEach(el => {
      const perm = (G.you.bf || []).find(x => String(x.id) === String(el.dataset.perm));
      const list = perm ? abilList(G.you, perm) : [];
      const any = list.some(a => canDo(G.you, perm, a));
      let b = el.querySelector('.psn-act');
      if (!any) { if (b) b.remove(); return; }
      if (b) return;
      b = document.createElement('button');
      b.className = 'psn-act';
      b.type = 'button';
      b.textContent = '☣';
      b.title = T('psn.abil');
      b.onclick = ev => {
        ev.preventDefault(); ev.stopPropagation();
        const p = picker();
        if (!p) { const a = list.find(x => canDo(G.you, perm, x)); if (a) activate(G.you, perm, a.key); return; }
        p(T('psn.abil') + ' · ' + nameOf(perm), nameOf(perm),
          list.map(a => ({ label: a.cost + ' — ' + a.eff, dis: !canDo(G.you, perm, a), tip: a.eff })),
          i => activate(G.you, perm, list[i].key), null, imgOf(perm.card));
      };
      el.appendChild(b);
    });
  }

  const baseRender = renderBoard;
  renderBoard = function () {
    const r = baseRender.apply(this, arguments);
    try { paintBadges(); } catch (e) {}
    return r;
  };

  /* ---------- Fleshless Gladiator desde el cementerio ---------- */
  function gladActive(P) {
    return !!(P && P === G.you && G.turn === 'you' && !G.over && corrupted(P));
  }

  function returnGladiator(P) {
    if (!gladActive(P) || !canPayFor(P, '{2}{B}')) return false;
    const nm = (P.gy || []).find(n => low(n) === CARD.glad);
    if (!nm) return false;
    if (!payFor(P, '{2}{B}')) return false;
    P.gy.splice(P.gy.indexOf(nm), 1);
    const perm = instantiate(nm, false, P.deck);
    if (!perm) return false;
    perm.tapped = true;
    perm.summoning = true;
    P.bf.push(perm);
    P.life -= 1;
    log(T('psn.glad'), 'you');
    paint();
    return true;
  }

  const pileBase = (typeof showPile === 'function') ? showPile : null;
  if (pileBase) {
    showPile = function (title, names, owner) {
      const r = pileBase.apply(this, arguments);
      try {
        if (owner !== 'you' || !gladActive(G.you)) return r;
        const box = document.getElementById('jPileView');
        if (!box) return r;
        const el = Array.prototype.slice.call(box.querySelectorAll('.bcard[data-nm]'))
          .find(e => low(e.dataset.nm) === CARD.glad);
        if (!el || el.querySelector('.psn-gy')) return r;
        const b = document.createElement('button');
        b.className = 'psn-act psn-gy';
        b.type = 'button';
        b.textContent = '☣';
        b.title = T('psn.gladGy');
        b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); returnGladiator(G.you); };
        el.appendChild(b);
      } catch (e) {}
      return r;
    };
  }

  window.POISON = {
    version: VERSION,
    corrupted, abilList, canDo, activate, returnGladiator
  };
})();
