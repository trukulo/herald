/* ============================================================
   rules-sets 6 · permanentes boca abajo: morph, megamorph, disfraz y capa
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-sets 5`.

   El motor no tiene permanentes boca abajo, así que esta capa las
   crea: un permanente boca abajo es una criatura 2/2 sin nombre, sin
   texto y sin habilidades. La carta real se guarda aparte, en
   `perm._morphCard`, y no se muestra hasta girarla.

   - Morph, megamorph y disfraz: la carta se lanza boca abajo por {3}
     desde la mano (botón «Boca abajo»). Se gira pagando su coste de
     morph/disfraz (botón «▲ …»), a velocidad de conjuro.
   - Megamorph: al girarse pone un contador +1/+1.
   - Capa y manifest: «cloak/manifest the top card of your library»
     pone la carta de arriba boca abajo como 2/2.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - No hay disparos de «cuando se gira boca arriba»: solo se
       restaura la carta y, si toca, el contador.
     - El disfraz no da ward {2} mientras está boca abajo.
     - La IA no lanza cartas boca abajo; las juega normales.
     - Si mueren dos cartas boca abajo a la vez, el cementerio puede
       intercambiar sus nombres.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 6';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const refresh = () => { try { renderBoard(); } catch (e) {} };
  const txtOf = c => String((c && (c.oracle || c.en || c.text)) || '');

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs6.faceDown': 'Boca abajo',
        'rs6.castDown': 'Lanzar boca abajo por {3}',
        'rs6.cast': '{p} lanza una carta boca abajo por {3}.',
        'rs6.flip': 'Girar boca arriba por {c}',
        'rs6.flipped': '{p} gira boca arriba {c}.',
        'rs6.mega': '{c} gira boca arriba con un contador +1/+1.',
        'rs6.cloak': '{p} pone boca abajo la carta de arriba de su biblioteca.',
        'rs6.noMana': 'No hay maná para {c}.',
        'rs6.notNow': 'Solo en tu fase principal.',
        'rs6.you': 'Tú',
        'rs6.ai': 'El rival'
      });
      Object.assign(I18N.en, {
        'rs6.faceDown': 'Face down',
        'rs6.castDown': 'Cast face down for {3}',
        'rs6.cast': '{p} casts a card face down for {3}.',
        'rs6.flip': 'Turn face up for {c}',
        'rs6.flipped': '{p} turns {c} face up.',
        'rs6.mega': '{c} turns face up with a +1/+1 counter.',
        'rs6.cloak': '{p} turns the top card of their library face down.',
        'rs6.noMana': 'Not enough mana for {c}.',
        'rs6.notNow': 'Only in your main phase.',
        'rs6.you': 'You',
        'rs6.ai': 'The opponent'
      });
      Object.assign(I18N.fr, {
        'rs6.faceDown': 'Face cachée',
        'rs6.castDown': 'Jouer face cachée pour {3}',
        'rs6.cast': '{p} joue une carte face cachée pour {3}.',
        'rs6.flip': 'Retourner face visible pour {c}',
        'rs6.flipped': '{p} retourne {c} face visible.',
        'rs6.mega': '{c} revient face visible avec un marqueur +1/+1.',
        'rs6.cloak': '{p} met la carte du dessus de sa bibliothèque face cachée.',
        'rs6.noMana': 'Pas assez de mana pour {c}.',
        'rs6.notNow': 'Seulement à votre phase principale.',
        'rs6.you': 'Vous',
        'rs6.ai': 'L’adversaire'
      });
    }
  } catch (e) {}

  const pname = P => T(P === G.you ? 'rs6.you' : 'rs6.ai');
  const timeOk = P => !G.over && (P !== G.you || (G.turn === 'you' && (G.phase === 'main1' || G.phase === 'main2')));

  /* ---------- lectura de la carta ---------- */
  function flipInfo(card) {
    const m = txtOf(card).match(/\b(megamorph|morph|disguise)\s+((?:\{[^}]*\})+)/i);
    if (!m) return null;
    return { kind: low(m[1]), cost: m[2] };
  }
  function canCastFaceDown(card) {
    if (!card || !card.creature) return false;
    const f = flipInfo(card);
    return !!(f && (f.kind === 'morph' || f.kind === 'megamorph' || f.kind === 'disguise'));
  }

  function faceCard() {
    const nm = T('rs6.faceDown');
    return {
      name: nm, type: 'Creature', type_line: 'Creature', oracle: '', en: '',
      mana: '', pow: 2, tou: 2, kw: [], creature: true, land: false, artLocked: false
    };
  }

  /* ---------- lanzar boca abajo desde la mano ---------- */
  function castFaceDown(P, idx, name) {
    if (!P || !G || G.over) return false;
    const nm = name || (P.hand || [])[idx];
    if (nm == null) return false;
    const i = (P.hand || []).findIndex(n => low(n) === low(nm));
    if (i < 0) return false;
    if (!timeOk(P)) { try { toast(T('rs6.notNow')); } catch (e) {} return false; }
    let card = null;
    try { card = cardOfSafe(nm); } catch (e) { card = null; }
    if (!canCastFaceDown(card)) return false;
    let cost = {};
    try { cost = costOf(Object.assign({}, card, { mana: '{3}' })); } catch (e) { cost = {}; }
    if (typeof canPay === 'function' && !canPay(P, cost, 0)) {
      try { toast(T('rs6.noMana', { c: card.name })); } catch (e) {}
      return false;
    }
    let perm = null;
    try { perm = instantiate(card.name, false, P.deck); } catch (e) { perm = null; }
    if (!perm) return false;
    try { if (typeof payMana === 'function' && !payMana(P, cost, 0)) return false; } catch (e) {}
    P.hand.splice(i, 1);
    const flip = flipInfo(card);
    perm._morphCard = card;
    perm._morphKind = flip.kind;
    perm.card = faceCard();
    perm.pow = 2; perm.tou = 2;
    perm.summoning = true;
    (P.bf = P.bf || []).push(perm);
    log(T('rs6.cast', { p: pname(P) }), who(P));
    refresh();
    return true;
  }

  /* ---------- girar boca arriba ---------- */
  function turnFaceUp(P, perm) {
    if (!P || !perm || !perm._morphCard || G.over) return false;
    if (!timeOk(P)) { try { toast(T('rs6.notNow')); } catch (e) {} return false; }
    const flip = flipInfo(perm._morphCard);
    const cost = {};
    if (flip) {
      let c = {};
      try { c = costOf(Object.assign({}, perm._morphCard, { mana: flip.cost })); } catch (e) { c = {}; }
      Object.assign(cost, c);
      if (typeof canPay === 'function' && !canPay(P, cost, 0)) {
        try { toast(T('rs6.noMana', { c: perm._morphCard.name })); } catch (e) {}
        return false;
      }
      try { if (typeof payMana === 'function' && !payMana(P, cost, 0)) return false; } catch (e) {}
    }
    const real = perm._morphCard;
    perm.card = real;
    perm.pow = real.pow || 0;
    perm.tou = real.tou || 0;
    perm._faceUp = true;
    delete perm._morphCard;
    if (flip && flip.kind === 'megamorph') {
      perm.ctr = (perm.ctr || 0) + 1;
      log(T('rs6.mega', { c: real.name }), who(P));
    } else {
      log(T('rs6.flipped', { p: pname(P), c: real.name }), who(P));
    }
    refresh();
    return true;
  }

  /* ---------- capa y manifest de la carta de arriba ---------- */
  function cloakTop(P, fromTop) {
    if (!P || !(P.deck || []).length) return null;
    const nm = P.deck.shift();
    let perm = null;
    try { perm = instantiate(nm, true, P.deck); } catch (e) { perm = null; }
    if (!perm) { P.deck.unshift(nm); return null; }
    let real = null;
    try { real = cardOfSafe(nm); } catch (e) { real = null; }
    perm.card = faceCard();
    perm.pow = 2; perm.tou = 2;
    perm.summoning = true;
    if (real) perm._morphCard = real;
    perm._cloaked = true;
    (P.bf = P.bf || []).push(perm);
    log(T('rs6.cloak', { p: pname(P) }), who(P));
    refresh();
    return perm;
  }

  /* ---------- enganches ---------- */
  if (typeof applySpell === 'function') {
    const as6Base = applySpell;
    applySpell = function (P, card, name) {
      const r = as6Base.apply(this, arguments);
      try {
        if (P && card && /\b(cloak|manifest)\b[^.]*\btop card of your library\b/i.test(txtOf(card))) {
          cloakTop(P, true);
        }
      } catch (e) {}
      return r;
    };
  }

  if (typeof checkDeaths === 'function') {
    const cd6Base = checkDeaths;
    checkDeaths = function () {
      const fake = [];
      ['you', 'ai'].forEach(k => {
        const P = G[k];
        ((P && P.bf) || []).forEach(x => { if (x && x._morphCard) fake.push([x.card.name, x._morphCard.name]); });
      });
      const r = cd6Base.apply(this, arguments);
      if (fake.length) {
        ['you', 'ai'].forEach(k => {
          const gy = G[k] && G[k].gy;
          if (!Array.isArray(gy)) return;
          for (let i = 0; i < gy.length; i++) {
            const m = fake.find(f => f[0] === gy[i]);
            if (m) gy[i] = m[1];
          }
        });
      }
      return r;
    };
  }

  /* ---------- interfaz ---------- */
  function badge(cls, text, title, onClick) {
    const b = document.createElement('button');
    b.className = cls; b.type = 'button'; b.textContent = text; b.title = title;
    b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); onClick(); };
    return b;
  }

  function paintHand() {
    if (typeof document === 'undefined' || !G.you) return;
    const box = document.getElementById('jYouHand');
    if (!box) return;
    const open = !G.over && G.turn === 'you' && (G.phase === 'main1' || G.phase === 'main2');
    box.querySelectorAll('.hcard').forEach(el => {
      const nm = el.dataset.nm;
      let card = null;
      try { card = nm ? cardOfSafe(nm) : null; } catch (e) { card = null; }
      const ok = !!card && canCastFaceDown(card) && open;
      let b = el.querySelector('.rs6-face');
      if (ok) {
        if (!b) {
          const idx = +el.dataset.hand;
          b = badge('rs6-face', '▼', T('rs6.castDown'), () => castFaceDown(G.you, idx, nm));
          el.appendChild(b);
        }
      } else if (b) b.remove();
    });
  }

  function paintFaceDown() {
    if (typeof document === 'undefined' || !G.you) return;
    const open = !G.over && G.turn === 'you' && (G.phase === 'main1' || G.phase === 'main2');
    const zone = document.getElementById('jYouBf');
    if (!zone) return;
    zone.querySelectorAll('.bcard[data-perm]').forEach(el => {
      const perm = (G.you.bf || []).find(x => x.id === +el.dataset.perm);
      let b = el.querySelector('.rs6-flip');
      if (perm && perm._morphCard && open) {
        const f = flipInfo(perm._morphCard);
        const label = '▲ ' + ((f && f.cost) || '');
        if (!b) {
          b = badge('rs6-flip', label, T('rs6.flip', { c: (f && f.cost) || '' }), () => turnFaceUp(G.you, perm));
          el.appendChild(b);
        } else {
          b.textContent = label;
          b.title = T('rs6.flip', { c: (f && f.cost) || '' });
        }
      } else if (b) b.remove();
    });
  }

  if (typeof renderBoard === 'function') {
    const rb6Base = renderBoard;
    renderBoard = function () {
      const r = rb6Base.apply(this, arguments);
      try { paintHand(); paintFaceDown(); } catch (e) {}
      return r;
    };
  }

  window.RULES_SETS6 = {
    version: VERSION,
    flipInfo, canCastFaceDown, castFaceDown, turnFaceUp, cloakTop, faceCard,
    checkDeathsWrapped: checkDeaths
  };
})();
