/* ============================================================
   rules-proto · Prototype y Reconfigure (BRO y NEO)
   ------------------------------------------------------------
   Las dos palabras solo aparecían en la lista de costes que
   `js/rules_core.js` ignora, así que el motor no las leía.

   1. Prototype (BRO, 18 cartas)
      «Prototype {coste} — P/T (You may cast this spell with
      different mana cost, color, and size. It keeps its
      abilities and types.)»
      En la mano, la carta lleva un botón «⧉». Al pulsarlo se paga
      el coste de prototipo, la carta entra al campo con la fuerza
      y la resistencia de prototipo y conserva tipos y habilidades.
      El clic normal de la carta sigue lanzándola por su coste
      completo con su tamaño normal.

   2. Reconfigure (NEO, 14 cartas)
      «Reconfigure {coste} ({coste}: Attach to target creature you
      control; or unattach from a creature. Reconfigure only as a
      sorcery. While attached, this isn't a creature.)»
      En tu campo, el artefacto criatura lleva un botón «⚙». Al
      pulsarlo, si no está anexado, se paga el coste y se anexa a
      una criatura tuya; si ya está anexado, se paga y se suelta.
      Mientras está anexado su carta pasa a «no criatura» y con la
      palabra equipo, así que el motor ya le da el bono de «equipped
      creature gets +X/+Y» y sus palabras clave.

   El permanente con prototipo toma el coste, el valor de maná y
   los colores del coste de prototipo (CR 718.4) y conserva tipos
   y habilidades.

   La IA usa Reconfigure: antes de lanzar, en su turno, anexa su
   artefacto a la criatura más grande que tiene.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - Reconfigure solo a velocidad de conjuro para el jugador.
     - Al perder la criatura anexada, el artefacto se suelta y
       vuelve a ser criatura en el siguiente repintado.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-proto 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (G && P === G.you) ? 'you' : 'ai';
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const isCrea = x => { try { return typeof isCreature === 'function' ? isCreature(x) : /creature/i.test(String((x && x.card && x.card.type) || '')); } catch (e) { return false; } };
  const has = (x, k) => { try { return typeof hasKw === 'function' ? hasKw(x, k) : (x && x.card && (x.card.kw || []).map(low).indexOf(k) >= 0); } catch (e) { return false; } };

  /* el motor no tiene `manaCost` global: el coste se lee con `costOf` */
  const toMana = s => {
    try { if (typeof costOf === 'function') return costOf({ mana: String(s == null ? '' : s) }); } catch (e) {}
    return { generic: 0, colors: {}, raw: '' };
  };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'prt.btn': '⧉',
        'prt.title': 'Prototipo {cost}: {p}/{t}. La carta conserva tipos y habilidades.',
        'prt.cast': 'Prototipo {cost}: {c} entra como {p}/{t}.',
        'prt.no': 'Prototipo: no puedes pagar {cost}.',
        'prc.btn': '⚙',
        'prc.title': 'Reconfigure {cost}: anexar a una criatura tuya o soltar.',
        'prc.pick': 'Elige la criatura a la que se anexa',
        'prc.pickSub': 'Mientras esté anexado no es una criatura.',
        'prc.attach': 'Reconfigure {cost}: {a} se anexa a {t}.',
        'prc.detach': 'Reconfigure {cost}: {a} se suelta.',
        'prc.no': 'Reconfigure: no puedes pagar {cost}.',
        'prc.gate': 'Reconfigure solo en tu fase principal.'
      });
      Object.assign(I18N.en, {
        'prt.btn': '⧉',
        'prt.title': 'Prototype {cost}: {p}/{t}. It keeps its types and abilities.',
        'prt.cast': 'Prototype {cost}: {c} enters as {p}/{t}.',
        'prt.no': 'Prototype: you cannot pay {cost}.',
        'prc.btn': '⚙',
        'prc.title': 'Reconfigure {cost}: attach to a creature you control or unattach.',
        'prc.pick': 'Choose the creature to attach to',
        'prc.pickSub': 'While attached, it is not a creature.',
        'prc.attach': 'Reconfigure {cost}: {a} is attached to {t}.',
        'prc.detach': 'Reconfigure {cost}: {a} is unattached.',
        'prc.no': 'Reconfigure: you cannot pay {cost}.',
        'prc.gate': 'Reconfigure only in your main phase.'
      });
      Object.assign(I18N.fr, {
        'prt.btn': '⧉',
        'prt.title': 'Prototype {cost} : {p}/{t}. Elle garde ses types et capacités.',
        'prt.cast': 'Prototype {cost} : {c} arrive en {p}/{t}.',
        'prt.no': 'Prototype : vous ne pouvez pas payer {cost}.',
        'prc.btn': '⚙',
        'prc.title': 'Reconfigure {cost} : attacher à une créature ou détacher.',
        'prc.pick': 'Choisissez la créature à qui l’attacher',
        'prc.pickSub': 'Tant qu’il est attaché, ce n’est pas une créature.',
        'prc.attach': 'Reconfigure {cost} : {a} est attaché à {t}.',
        'prc.detach': 'Reconfigure {cost} : {a} est détaché.',
        'prc.no': 'Reconfigure : vous ne pouvez pas payer {cost}.',
        'prc.gate': 'Reconfigure : seulement à votre phase principale.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · PROTOTYPE
     ============================================================ */
  /* valor de maná y colores del coste de prototipo */
  function manaValueOf(s) {
    let n = 0;
    String(s || '').replace(/\{([^}]+)\}/g, (m, k) => { n += /^\d+$/.test(k) ? +k : 1; return m; });
    return n;
  }
  function colorsOf(s) {
    const out = [];
    String(s || '').replace(/\{([^}]+)\}/g, (m, k) => {
      if ('WUBRG'.indexOf(k) >= 0 && out.indexOf(k) < 0) out.push(k);
      return m;
    });
    return out;
  }

  function protoInfo(cardOrText) {
    const t = typeof cardOrText === 'string' ? cardOrText : enText(cardOrText);
    const m = t.match(/prototype\s*((?:\{[^}]+\})+)\s*[\u2014\u2013-]\s*(\d+)\s*\/\s*(\d+)/i);
    if (!m) return null;
    return { cost: m[1], pow: +m[2], tou: +m[3] };
  }

  function cardFrom(P, idx) {
    const nm = (P && P.hand || [])[idx];
    if (nm == null) return null;
    try { return typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null; }
    catch (e) { return null; }
  }

  function canProto(P, idx) {
    if (!P || !G || G.over) return false;
    const card = cardFrom(P, idx);
    const info = card ? protoInfo(card) : null;
    if (!info || card.land) return false;
    try { return typeof canPay === 'function' ? !!canPay(P, toMana(info.cost), 0) : true; }
    catch (e) { return false; }
  }

  function doProto(P, idx, quiet) {
    if (!P || !G || G.over) return false;
    const card = cardFrom(P, idx);
    const info = card ? protoInfo(card) : null;
    if (!info || card.land) return false;
    const mana = toMana(info.cost);
    if (typeof canPay === 'function' && !canPay(P, mana, 0)) {
      if (!quiet && P === G.you && typeof toast === 'function') toast(T('prt.no', { cost: info.cost }));
      return false;
    }
    if (typeof payMana === 'function' && !payMana(P, mana, 0)) return false;

    P.hand.splice(idx, 1);
    const perm = (typeof instantiate === 'function')
      ? instantiate(card.name, false, P.deck)
      : { id: Math.random(), name: card.name, card: card, tapped: false, dmg: 0, a: 0, b: 0, ctr: 0, mctr: 0 };
    /* CR 718.4: el hechizo con prototipo tiene el coste, el color y el tamaño de
       prototipo; el permanente conserva tipos y habilidades */
    const cols = colorsOf(info.cost);
    perm.card = Object.assign({}, card, {
      mana: info.cost,
      cmc: manaValueOf(info.cost),
      colors: cols,
      ci: cols
    });
    perm.pow = info.pow;
    perm.tou = info.tou;
    perm._proto = true;
    perm.summoning = !has(perm, 'haste');
    (P.bf = P.bf || []).push(perm);

    /* «enters with N +1/+1 counters» */
    try {
      const cm = low(card.oracle).match(/enters with (a|one|two|three|four) \+1\/\+1 counters?/);
      if (cm && typeof addCtr === 'function') addCtr(perm, ({ a: 1, one: 1, two: 2, three: 3, four: 4 }[cm[1]] || 1));
    } catch (e) {}

    if (!quiet) log(T('prt.cast', { cost: info.cost, c: nameOf(perm), p: info.pow, t: info.tou }), who(P));
    try { if (typeof applyTrigger === 'function') applyTrigger(P, perm, 'etb'); } catch (e) {}
    paint();
    return true;
  }

  /* ============================================================
     2 · RECONFIGURE
     ============================================================ */
  function reconfigCost(cardOrText) {
    const t = typeof cardOrText === 'string' ? cardOrText : enText(cardOrText);
    const m = t.match(/reconfigure\s*((?:\{[^}]+\})+)/i);
    return m ? m[1] : null;
  }

  function isReconf(perm) {
    return !!(perm && perm.card && reconfigCost(perm.card));
  }

  const isAttached = perm => !!(perm && perm._reconfAttach && perm.equipTo != null);

  function creaturesFor(P, perm) {
    return ((P && P.bf) || []).filter(x => x && x !== perm && isCrea(x));
  }

  function canReconfig(P, perm) {
    if (!P || !G || G.over) return false;
    if (!perm || (P.bf || []).indexOf(perm) < 0 || !isReconf(perm)) return false;
    if (G.turn !== who(P)) return false;
    /* el turno de la IA no tiene fase principal marcada */
    if (P === G.you && G.phase !== 'main1' && G.phase !== 'main2') return false;
    const cost = reconfigCost(perm.card);
    if (!cost) return false;
    if (!isAttached(perm) && !creaturesFor(P, perm).length) return false;
    try { return typeof canPay === 'function' ? !!canPay(P, toMana(cost), 0) : true; }
    catch (e) { return false; }
  }

  function restore(perm) {
    if (perm && perm._reconfBase) {
      perm.card = perm._reconfBase;
      perm.equipTo = null;
      perm._reconfAttach = false;
    }
  }

  function doReconfig(P, perm, target, quiet) {
    if (!P || !G || G.over) return false;
    if (!perm || (P.bf || []).indexOf(perm) < 0 || !isReconf(perm)) return false;
    if (G.turn !== who(P)) return false;
    if (P === G.you && G.phase !== 'main1' && G.phase !== 'main2') {
      if (!quiet && typeof toast === 'function') toast(T('prc.gate'));
      return false;
    }
    const cost = reconfigCost(perm.card);
    const mana = toMana(cost);
    const wasAttached = isAttached(perm);
    if (!wasAttached && (!target || !isCrea(target) || target === perm)) return false;
    if (typeof canPay === 'function' && !canPay(P, mana, 0)) {
      if (!quiet && P === G.you && typeof toast === 'function') toast(T('prc.no', { cost: cost }));
      return false;
    }
    if (typeof payMana === 'function' && !payMana(P, mana, 0)) return false;

    if (wasAttached) {
      restore(perm);
      if (!quiet) log(T('prc.detach', { cost: cost, a: nameOf(perm) }), who(P));
    } else {
      if (!perm._reconfBase) perm._reconfBase = perm.card;
      const base = perm._reconfBase;
      perm.card = Object.assign({}, base, {
        creature: false,
        land: false,
        kw: (base.kw || []).concat(['equip'])
      });
      perm.equipTo = target.id;
      perm._reconfAttach = true;
      if (!quiet) log(T('prc.attach', { cost: cost, a: nameOf(perm), t: nameOf(target) }), who(P));
    }
    paint();
    return true;
  }

  /* si la criatura anexada deja el campo, el artefacto vuelve a ser criatura */
  function sanitize(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.forEach(perm => {
      if (!perm || !perm._reconfBase) return;
      if (!perm._reconfAttach) return;
      const tg = perm.equipTo != null ? P.bf.find(y => y && y.id === perm.equipTo) : null;
      if (!tg || !isCrea(tg)) { restore(perm); n++; }
    });
    return n;
  }

  /* ============================================================
     3 · BOTONES
     ============================================================ */
  function makeBtn(cls, label, title, fn, color) {
    const b = document.createElement('button');
    b.className = cls;
    b.type = 'button';
    b.textContent = label;
    b.title = title;
    b.style.cssText = 'position:absolute;right:3px;bottom:3px;z-index:8;min-width:18px;height:18px;' +
      'padding:0 4px;border-radius:6px;border:1px solid #ffe9c2;background:' + (color || '#f2cf9a') + ';color:#1a1206;' +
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
      const info = card ? protoInfo(card) : null;
      const old = el.querySelector('.rpr-proto');
      if (!info) { if (old) old.remove(); return; }
      const title = T('prt.title', { cost: info.cost, p: info.pow, t: info.tou });
      if (old) { old.title = title; return; }
      el.appendChild(makeBtn('rpr-proto', T('prt.btn'), title, () => doProto(G.you, idx, false)));
    });
  }

  function paintBoard() {
    const box = typeof document !== 'undefined' ? document.getElementById('jYouBf') : null;
    if (!box || !G || !G.you) return;
    (G.you.bf || []).forEach(perm => {
      const el = box.querySelector('.bcard[data-perm="' + perm.id + '"]');
      if (!el) return;
      const old = el.querySelector('.rpr-reconf');
      if (!isReconf(perm)) { if (old) old.remove(); return; }
      const cost = reconfigCost(perm.card);
      if (!canReconfig(G.you, perm)) { if (old) old.remove(); return; }
      if (old) { old.title = T('prc.title', { cost: cost }); return; }
      el.appendChild(makeBtn('rpr-reconf', T('prc.btn'), T('prc.title', { cost: cost }), () => {
        if (isAttached(perm)) { doReconfig(G.you, perm, null, false); return; }
        const pool = creaturesFor(G.you, perm);
        if (!pool.length) return;
        const go = tg => doReconfig(G.you, perm, tg, false);
        if (typeof picker === 'function' && !(typeof autoPilot === 'function' && autoPilot())) {
          picker(T('prc.pick'), T('prc.pickSub'),
            pool.map(x => ({
              label: nameOf(x),
              tip: nameOf(x),
              img: (typeof cardImg === 'function' ? cardImg(x.card) : '')
            })),
            i => { if (pool[i]) go(pool[i]); });
        } else go(pool[0]);
      }, '#c9b6f2'));
    });
  }

  if (typeof document !== 'undefined' && typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      try {
        if (G && G.you) sanitize(G.you);
        if (G && G.ai) sanitize(G.ai);
      } catch (e) {}
      const r = rbBase.apply(this, arguments);
      try { paintHand(); paintBoard(); } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     4 · LA IA TAMBIÉN LO USA
     ============================================================ */
  function aiReconfigure(P) {
    if (!P || !G || G.over) return 0;
    if (P !== G.ai && !(G.auto && P === G.you)) return 0;
    if (G.turn !== (P === G.you ? 'you' : 'ai')) return 0;
    let n = 0;
    ((P.bf) || []).slice().forEach(perm => {
      if (!isReconf(perm) || isAttached(perm)) return;
      const cost = reconfigCost(perm.card);
      if (!cost) return;
      try { if (typeof canPay === 'function' && !canPay(P, toMana(cost), 0)) return; } catch (e) { return; }
      const pool = creaturesFor(P, perm).slice().sort((a, b) => {
        try { return (typeof pwOf === 'function' ? pwOf(b) : 0) - (typeof pwOf === 'function' ? pwOf(a) : 0); }
        catch (e) { return 0; }
      });
      if (!pool.length) return;
      if (doReconfig(P, perm, pool[0], true)) n++;
    });
    return n;
  }

  if (typeof aiCast === 'function') {
    const castBase = aiCast;
    aiCast = async function (P, max) {
      try { if (P && (P === G.ai || (G.auto && P === G.you))) aiReconfigure(P); } catch (e) {}
      return castBase.apply(this, arguments);
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.PROTO = {
    version: VERSION, protoInfo, canProto, doProto,
    reconfigCost, isReconf, isAttached, canReconfig, doReconfig, sanitize, aiReconfigure
  };
})();
