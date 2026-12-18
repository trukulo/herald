/* ============================================================
   rules-sets 10 · adamant, behold, forage y valiant
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-sets 9`.

   - Adamant (ELD): «If at least three <color> mana was spent to
     cast this spell, …». Se anota el color del maná gastado al
     pagar y se aplica la cláusula solo si se pagaron tres o más
     de ese color. La cláusula se quita del texto antes de que el
     motor la resuelva, para que no se aplique siempre.
   - Behold (ECL): «As an additional cost to cast this spell,
     behold an Elf or pay {2}» / «behold an Elf and exile it».
     Behold a permanent: se elige un permanente de ese tipo que
     controlas o se revela una carta de ese tipo de la mano. Si
     hay que exiliarlo, se exilia y vuelve a la mano cuando la
     criatura deja el campo.
   - Forage (BLB): «When this creature enters, you may forage.
     If you do, …». Forage = exiliar tres cartas del cementerio o
     sacrificar una Comida. Después se aplica la cláusula «if you
     do» / «when you do».
   - Valiant (BLB): «Whenever this creature becomes the target of
     a spell or ability you control for the first time each turn,
     …». Se dispara una vez por turno cuando un hechizo o
     habilidad tuyo apunta a una criatura tuya.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Adamant cuenta el color de cada unidad de maná gastada;
       una fuente que da varios colores se anota con el primero.
     - Behold elige solo (la IA y el jugador no abren selector):
       prefiere una carta de la mano y, si no, el permanente más
       barato. «Behold an Elf or pay {2}» paga {2} solo si no hay
       un Elfo disponible.
     - Forage se hace siempre que se puede (no pregunta).
     - Valiant se dispara cuando el motor apunta a la criatura
       propia más grande (o al objetivo elegido a mano).
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 10';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = c => String((c && (c.oracle || c.en || c.text)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const refresh = () => { try { renderBoard(); } catch (e) {} };
  const nameOf = c => { try { return typeof cardName === 'function' ? cardName(c) : ((c && c.name) || ''); } catch (e) { return (c && c.name) || ''; } };
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : !!(x && x.card && /creature/i.test(String(x.card.type || ''))));

  const POS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const numOf = w => {
    const s = low(w);
    if (/^\d+$/.test(s)) return Number(s);
    return POS[s] == null ? null : POS[s];
  };

  /* ============================================================
     1 · ADAMANT
     ============================================================ */
  const ADAMANT_COLOR = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };

  function adamantInfo(card) {
    const m = txtOf(card).match(/adamant\s*[—–-]\s*if at least three ([a-z]+) mana was spent to cast this spell,\s*([^.\n]+)/i);
    if (!m) return null;
    return { color: ADAMANT_COLOR[low(m[1])] || null, effect: m[2].trim() };
  }

  function stripAdamant(text) {
    return String(text || '')
      .replace(/\s*adamant\s*[—–-]\s*if at least three [a-z]+ mana was spent to cast this spell,[^.\n]*\.?/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function adamantMet(info, spent) {
    if (!info || !info.color) return false;
    return ((spent && spent[info.color]) || 0) >= 3;
  }

  /* colores de maná que se gastarían al pagar este coste (misma elección que payMana) */
  function simulateSpend(P, cost, extra) {
    const spent = {};
    if (!P || !cost) return spent;
    const need = Object.assign({}, cost.colors || {});
    let generic = (cost.generic || 0) + (extra || 0);
    const avail = [];
    ((P.bf) || []).forEach(x => {
      if (!x || x.tapped) return;
      if (isCrea(x) && x.summoning) return;
      let units = [];
      try { units = typeof manaUnits === 'function' ? manaUnits(x) : []; } catch (e) { units = []; }
      if (units && units.length) avail.push({ units: units.map(u => u.slice()) });
    });
    const take = col => {
      let best = null;
      avail.forEach(a => {
        const i = a.units.findIndex(u => !col || u.includes(col));
        if (i < 0) return;
        if (!best || a.units[i].length < best.u.length) best = { a, i, u: a.units[i] };
      });
      if (!best) return false;
      const u = best.a.units.splice(best.i, 1)[0];
      const c = col || (u && u.length ? u[0] : null);
      if (c && 'WUBRG'.includes(c)) spent[c] = (spent[c] || 0) + 1;
      return true;
    };
    let ok = true;
    Object.keys(need).forEach(col => {
      for (let i = 0; i < need[col] && ok; i++) ok = take(col);
    });
    while (ok && generic > 0) { ok = take(null); generic--; }
    return spent;
  }

  function applyAdamant(P, card, info, perm) {
    if (!P || !info) return false;
    const eff = info.effect || '';
    if (/enters with (a|an|one|two|three|\d+) \+1\/\+1 counters?/i.test(eff)) {
      const m = eff.match(/enters with (a|an|one|two|three|\d+) \+1\/\+1 counters?/i);
      const n = numOf(m[1]) || 1;
      if (perm && typeof addCtr === 'function') addCtr(perm, n);
      log(nameOf(card) + ': adamant, enters with ' + n + ' +1/+1 counter' + (n === 1 ? '' : 's') + '.', who(P));
      return true;
    }
    if (/you gain (\d+) life for each creature you control/i.test(eff)) {
      const m = eff.match(/you gain (\d+) life for each creature you control/i);
      const per = +m[1] || 1;
      const n = ((P.bf) || []).filter(x => x && x.card && isCrea(x)).length;
      P.life = (P.life || 0) + per * n;
      log(nameOf(card) + ': adamant, you gain ' + (per * n) + ' life.', who(P));
      return true;
    }
    if (/deals? (\d+) damage to that creature's controller/i.test(eff)) {
      const m = eff.match(/deals? (\d+) damage to that creature's controller/i);
      const n = +m[1] || 0;
      const foe = P === G.you ? G.ai : G.you;
      if (foe && n) foe.life = (foe.life || 0) - n;
      log(nameOf(card) + ': adamant, ' + n + ' damage to the controller.', who(P));
      return true;
    }
    if (/create (?:a|an|one) food token/i.test(eff)) {
      if (typeof spawnToken === 'function') {
        spawnToken(P, { name: 'Food', creature: false, artifact: true, cols: [], pt: null, kw: [] });
      }
      log(nameOf(card) + ': adamant, create a Food token.', who(P));
      return true;
    }
    try {
      return applySpell(P, Object.assign({}, card, { oracle: eff + '.' }), nameOf(card), true);
    } catch (e) { return false; }
  }

  /* ============================================================
     2 · BEHOLD
     ============================================================ */
  /* Behold a permanent: choose a permanent of that type you control or reveal a card of that type from your hand. */
  function beholdInfo(card) {
    const m = txtOf(card).match(/as an additional cost to cast this spell,\s*behold an? ([a-z]+)(?: or pay (\{[^}]+\}))?( and exile it)?/i);
    if (!m) return null;
    return { type: m[1], pay: m[2] || null, exile: !!m[3] };
  }

  function beholdPool(P, type, excludeName) {
    const out = [];
    if (!P) return out;
    const ty = low(type);
    const isType = c => c && new RegExp('\\b' + ty + '\\b', 'i').test(String(c.type || ''));
    ((P.hand) || []).forEach(nm => {
      if (excludeName != null && low(nm) === low(excludeName)) return;
      let c = null;
      try { c = typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null; } catch (e) { c = null; }
      if (isType(c)) out.push({ from: 'hand', name: nm, card: c });
    });
    ((P.bf) || []).forEach(x => {
      if (x && x.card && isType(x.card)) out.push({ from: 'bf', name: x.name || x.card.name, perm: x, card: x.card });
    });
    return out;
  }

  function pickBehold(pool) {
    if (!pool || !pool.length) return null;
    const hand = pool.filter(e => e.from === 'hand');
    if (hand.length) return hand[0];
    return pool.slice().sort((a, b) => ((a.card && a.card.cmc) || 0) - ((b.card && b.card.cmc) || 0))[0];
  }

  function exileBeheld(P, card, perm, victim) {
    if (!P || !victim) return false;
    let name = victim.name;
    if (victim.from === 'hand') {
      const i = (P.hand || []).findIndex(n => low(n) === low(name));
      if (i >= 0) P.hand.splice(i, 1);
    } else if (victim.from === 'bf' && victim.perm) {
      P.bf = (P.bf || []).filter(x => x !== victim.perm);
      (P.bf || []).forEach(y => { if (y.equipTo === victim.perm.id) y.equipTo = null; });
      if (victim.perm.token) name = null;
    }
    if (name) {
      P.exile = P.exile || [];
      P.exile.push(name);
    }
    if (perm) {
      perm._beheld = { name: name, owner: P };
      if (!G._beheld) G._beheld = [];
      G._beheld.push({ perm: perm, owner: P, name: name });
    }
    log(nameOf(card) + ': behold, ' + (name || 'a token') + ' is exiled.', who(P));
    return true;
  }

  function flushBeheld() {
    if (!G || !G._beheld || !G._beheld.length) return 0;
    let n = 0;
    const keep = [];
    G._beheld.forEach(r => {
      if (!r || !r.perm) return;
      const owner = r.owner;
      const onBoard = owner && (owner.bf || []).indexOf(r.perm) >= 0;
      if (onBoard) { keep.push(r); return; }
      if (r.name && owner) {
        const ei = (owner.exile || []).findIndex(nm => low(nm) === low(r.name));
        if (ei >= 0) owner.exile.splice(ei, 1);
        owner.hand = owner.hand || [];
        owner.hand.push(r.name);
        log(nameOf(r.perm.card) + ' leaves: ' + r.name + ' returns to hand.', who(owner));
      }
      n++;
    });
    G._beheld = keep;
    return n;
  }

  /* ============================================================
     3 · FORAGE
     ============================================================ */
  function forageInfo(card) {
    const text = txtOf(card);
    if (!/\bforage\b/i.test(text)) return null;
    const m = text.match(/(?:if|when) you do,\s*([^.\n]+)/i);
    return { effect: m ? m[1].trim() : '' };
  }

  function foodOf(P) {
    return ((P && P.bf) || []).find(x => x && x.card && (/food/i.test(String(x.card.name || '')) || /food/i.test(String(x.card.type || '')))) || null;
  }

  function canForage(P) {
    if (!P) return false;
    if (((P.gy) || []).length >= 3) return true;
    return !!foodOf(P);
  }

  function doForage(P) {
    if (!P) return false;
    if (((P.gy) || []).length >= 3) {
      const exiled = P.gy.splice(0, 3);
      P.exile = P.exile || [];
      exiled.forEach(nm => P.exile.push(nm));
      log('Forage: exile three cards from the graveyard.', who(P));
      return true;
    }
    const food = foodOf(P);
    if (food) {
      P.bf = (P.bf || []).filter(x => x !== food);
      (P.bf || []).forEach(y => { if (y.equipTo === food.id) y.equipTo = null; });
      if (!food.token) { P.gy = P.gy || []; P.gy.push(food.name); }
      log('Forage: sacrifice a Food.', who(P));
      return true;
    }
    return false;
  }

  function applyForageEffect(P, perm, info) {
    const eff = (info && info.effect) || '';
    if (!eff) return false;
    if (/put (a|an|one|two|three|\d+) \+1\/\+1 counters? on it/i.test(eff)) {
      const m = eff.match(/put (a|an|one|two|three|\d+) \+1\/\+1 counters? on it/i);
      const n = numOf(m[1]) || 1;
      if (perm && typeof addCtr === 'function') addCtr(perm, n);
      log(nameOf(perm && perm.card) + ': forage, ' + n + ' +1/+1 counter' + (n === 1 ? '' : 's') + '.', who(P));
      return true;
    }
    if (/return target permanent card from your graveyard to your hand/i.test(eff)) {
      const gy = P.gy || [];
      for (let i = gy.length - 1; i >= 0; i--) {
        let c = null;
        try { c = typeof cardOfSafe === 'function' ? cardOfSafe(gy[i]) : null; } catch (e) { c = null; }
        if (c && c.type && !/instant|sorcery/i.test(c.type)) {
          const nm = gy.splice(i, 1)[0];
          P.hand = P.hand || [];
          P.hand.push(nm);
          log('Forage: ' + nm + ' returns to hand.', who(P));
          return true;
        }
      }
      return false;
    }
    if (/draw (a|an|one|two|three|\d+) cards?/i.test(eff)) {
      const m = eff.match(/draw (a|an|one|two|three|\d+) cards?/i);
      const n = numOf(m[1]) || 1;
      if (typeof draw === 'function') draw(P, n);
      log('Forage: draw ' + n + ' card' + (n === 1 ? '' : 's') + '.', who(P));
      return true;
    }
    try {
      return applySpell(P, Object.assign({}, perm && perm.card, { oracle: eff + '.' }), nameOf(perm && perm.card), true);
    } catch (e) { return false; }
  }

  /* ============================================================
     4 · VALIANT
     ============================================================ */
  function valiantInfo(card) {
    const m = txtOf(card).match(/valiant\s*[—–-]\s*whenever this creature becomes the target of a spell or ability you control for the first time each turn,\s*([\s\S]+)/i);
    if (!m) return null;
    return { effect: m[1].trim() };
  }

  function valiantTargets(P, card) {
    if (!P || !card) return [];
    const o = txtOf(card);
    if (!/\btarget\b/i.test(o)) return [];
    const own = ((P.bf) || []).filter(x => x && x.card);
    const out = [];
    const add = x => { if (x && own.indexOf(x) >= 0 && out.indexOf(x) < 0) out.push(x); };
    if (G._manualTarget && own.indexOf(G._manualTarget) >= 0) add(G._manualTarget);
    let spec = null;
    try { spec = typeof targetSpecOf === 'function' ? targetSpecOf(o) : null; } catch (e) { spec = null; }
    const sideYou = !!(spec && spec.side === 'you');
    const ownEffect = /gets? \+\d+\/\+\d+|put .*counter/i.test(o) && !/opponent controls|you don't control/i.test(o);
    if (sideYou || (!spec || !spec.side) && ownEffect) {
      if (!out.length) {
        let tg = null;
        try { tg = typeof bestTargets === 'function' ? bestTargets(P, 'self')[0] : null; } catch (e) { tg = null; }
        add(tg);
      }
    }
    return out;
  }

  function applyValiantEffect(P, perm, eff) {
    if (!P || !eff) return false;
    const m = eff.match(/mice you control get \+(\d+)\/\+(\d+) until end of turn/i);
    if (m) {
      const p = +m[1] || 0, t = +m[2] || 0;
      ((P.bf) || []).forEach(x => {
        if (!x || !x.card) return;
        const ty = String(x.card.type || '');
        if (!/\bmouse\b/i.test(ty) && !/\bmice\b/i.test(ty)) return;
        if (!isCrea(x)) return;
        x.a = (x.a || 0) + p;
        x.b = (x.b || 0) + t;
        x.tempBoostP = (x.tempBoostP || 0) + p;
        x.tempBoostT = (x.tempBoostT || 0) + t;
      });
      log(nameOf(perm && perm.card) + ': valiant, Mice get +' + p + '/+' + t + '.', who(P));
      return true;
    }
    if (/exile the top card of your library/i.test(eff)) {
      try {
        if (typeof window !== 'undefined' && window.RULES_SETS9 && typeof window.RULES_SETS9.exileTop === 'function') {
          window.RULES_SETS9.exileTop(P, 1, false);
        } else if ((P.lib || []).length) {
          P.exile = P.exile || [];
          P.exile.push(P.lib.shift());
        }
      } catch (e) {}
      log(nameOf(perm && perm.card) + ': valiant, exile the top card.', who(P));
      return true;
    }
    if (/discard a card/i.test(eff)) {
      if ((P.hand || []).length && typeof discardOne === 'function') {
        discardOne(P);
        if (/draw a card/i.test(eff) && typeof draw === 'function') draw(P, 1);
      }
      log(nameOf(perm && perm.card) + ': valiant, discard and draw.', who(P));
      return true;
    }
    try {
      return applySpell(P, Object.assign({}, perm && perm.card, { oracle: eff }), nameOf(perm && perm.card), true);
    } catch (e) { return false; }
  }

  function triggerValiant(P, perm) {
    if (!P || !perm || !perm.card) return false;
    const info = valiantInfo(perm.card);
    if (!info) return false;
    if (perm._valiantTurn === G.turnNo) return false;
    perm._valiantTurn = G.turnNo;
    applyValiantEffect(P, perm, info.effect);
    return true;
  }

  /* ============================================================
     5 · ENVOLTORIOS DEL MOTOR
     ============================================================ */
  if (typeof payMana === 'function') {
    const payBase = payMana;
    payMana = function (P, cost, extra) {
      const spent = simulateSpend(P, cost, extra);
      const r = payBase.apply(this, arguments);
      if (r) { try { G._manaSpent = spent; } catch (e) {} }
      return r;
    };
  }

  if (typeof kickerCounters === 'function') {
    const kickBase = kickerCounters;
    kickerCounters = function (card) {
      if (card && /\badamant\b/i.test(txtOf(card))) return 0;
      return kickBase.apply(this, arguments);
    };
  }

  const spellBase = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    let c = card;
    if (c && c.oracle && /\badamant\b/i.test(c.oracle)) {
      const clean = stripAdamant(c.oracle);
      if (!clean) return 0;
      c = Object.assign({}, c, { oracle: clean });
    }
    try {
      if (!G._valiantBusy && P && c) {
        const targets = valiantTargets(P, c);
        if (targets.length) {
          G._valiantBusy = true;
          try { targets.forEach(tg => triggerValiant(P, tg)); } finally { G._valiantBusy = false; }
        }
      }
    } catch (e) {}
    const args = [].slice.call(arguments);
    args[1] = c;
    return spellBase.apply(this, args);
  };

  if (typeof applyTrigger === 'function') {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = trigBase.apply(this, arguments);
      try {
        if (kind === 'etb' && P && perm && perm.card && !perm._foraged) {
          const info = forageInfo(perm.card);
          if (info) {
            perm._foraged = true;
            if (doForage(P)) applyForageEffect(P, perm, info);
          }
        }
      } catch (e) {}
      return r;
    };
  }

  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      if (!P || asCommander || idx < 0) return playBase.apply(this, arguments);
      const nm = P.hand && P.hand[idx];
      if (nm == null) return playBase.apply(this, arguments);
      let card = null;
      try { card = typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null; } catch (e) { card = null; }
      if (!card) return playBase.apply(this, arguments);

      const ad = adamantInfo(card);
      const bh = beholdInfo(card);
      let tempMana = null;
      let exileVictim = null;
      if (bh) {
        const pool = beholdPool(P, bh.type, nm);
        if (bh.exile) {
          if (!pool.length) {
            if (P === G.you && typeof toast === 'function') toast('Behold: no ' + bh.type + ' available.');
            return false;
          }
          exileVictim = pickBehold(pool);
        } else if (bh.pay) {
          if (!pool.length) {
            tempMana = card.mana;
            card.mana = String(card.mana || '') + bh.pay;
          }
        }
      }
      const ids = {};
      ((P.bf) || []).forEach(x => { ids[x.id] = true; });
      let preSpent = {};
      try { preSpent = simulateSpend(P, typeof costOf === 'function' ? costOf(card) : null, 0); } catch (e) { preSpent = {}; }
      G._manaSpent = null;
      let ok = false;
      try {
        ok = playBase.apply(this, arguments);
      } finally {
        if (tempMana != null) card.mana = tempMana;
      }
      if (!ok) return false;
      const spent = G._manaSpent || preSpent || {};
      const newPerm = ((P.bf) || []).find(x => !ids[x.id] && x.card && low(x.card.name) === low(card.name));
      if (ad && adamantMet(ad, spent)) {
        try { applyAdamant(P, card, ad, newPerm); } catch (e) {}
      }
      if (bh && bh.exile && exileVictim) {
        try { exileBeheld(P, card, newPerm, exileVictim); } catch (e) {}
      }
      return true;
    };
  }

  /* devolver lo desterrado por behold cuando la criatura deja el campo */
  function hookRender() {
    try {
      const base = typeof window !== 'undefined' ? window.renderBoard : null;
      if (typeof base !== 'function' || base._beholdHook) return;
      const wrap = function rulesBeholdRender() {
        try { flushBeheld(); } catch (e) {}
        return base.apply(this, arguments);
      };
      wrap._beholdHook = true;
      window.renderBoard = wrap;
      try { renderBoard = wrap; } catch (e) {}
    } catch (e) {}
  }
  function hookKill() {
    try {
      const base = typeof window !== 'undefined' ? window.killPermanent : null;
      if (typeof base !== 'function' || base._beholdHook) return;
      const wrap = function rulesBeholdKill(P, perm) {
        const r = base.apply(this, arguments);
        try { flushBeheld(); } catch (e) {}
        return r;
      };
      wrap._beholdHook = true;
      window.killPermanent = wrap;
      try { killPermanent = wrap; } catch (e) {}
    } catch (e) {}
  }
  hookRender();
  hookKill();
  try { setTimeout(() => { hookRender(); hookKill(); }, 0); setTimeout(() => { hookRender(); hookKill(); }, 1500); } catch (e) {}

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_SETS10 = {
    version: VERSION,
    adamantInfo, stripAdamant, adamantMet, simulateSpend, applyAdamant,
    beholdInfo, beholdPool, pickBehold, exileBeheld, flushBeheld,
    forageInfo, canForage, doForage, applyForageEffect,
    valiantInfo, valiantTargets, triggerValiant, applyValiantEffect,
    applySpellWrapped: applySpell,
    applyTriggerWrapped: typeof applyTrigger === 'function' ? applyTrigger : null,
    playFromHandWrapped: typeof playFromHand === 'function' ? playFromHand : null,
    payManaWrapped: typeof payMana === 'function' ? payMana : null,
    kickerCountersWrapped: typeof kickerCounters === 'function' ? kickerCounters : null
  };
})();
