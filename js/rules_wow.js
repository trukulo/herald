/* ============================================================
   rules-wow · reglas que faltaban en los sets de War of the Worlds
   ------------------------------------------------------------
   Sets: BLB, ECL, ELD, FDN, M20 (los participantes de WoW con
   huecos en `tools/forge_gap.mjs`).

     1. Changeling: el permanente es de todos los tipos de criatura
        (también fichas, equipo que lo concede y «loses all creature
        types» de Nameless Inversion).
     2. Adamant: «If at least three <color> mana was spent to cast
        this spell, …» y la variante «three mana of the same color».
        Se guarda el color del maná pagado con `payMana`; la cláusula
        se quita del texto antes de que la resuelva el motor.
     3. Forage: exiliar tres cartas del cementerio o sacrificar una
        Comida; ETB «you may forage», coste adicional «forage or pay»,
        «At the beginning of combat…», «Whenever you forage» y coste
        «Forage» de habilidades activadas.
     4. Valiant: una vez por turno cuando un hechizo o habilidad
        propio apunta a la criatura; efectos de las 9 cartas de BLB.
     5. Reveal their hand: Thought-Stalker Warlock (BLB) y Atemsis,
        All-Seeing (M20).
     6. Conspire: Raiding Schemes (ECL) concede conspire a cada
        hechizo no criatura; se giran dos criaturas propias no giradas
        que compartan color con el hechizo y el hechizo se resuelve
        dos veces.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Adamant: una fuente que produce varios colores se anota con
       el color elegido al pagar; en maná genérico se toma el primero.
     - Forage se hace siempre que se puede (no pregunta). Con varias
       opciones se exilian primero tres cartas del cementerio.
     - Valiant no distingue si el objetivo lo eligió el jugador o la
       IA; usa el mismo objetivo que resolvería el motor.
     - Conspire copia con los mismos objetivos (no se eligen nuevos).
     - Osteomancer Adept y Thornvault Forager: se reconoce la palabra
       y el coste Forage, pero lanzar desde el cementerio y la
       habilidad de maná de dos colores quedan como aproximación.
     - Celestial Reunion y el coste «Behold» del flashback de Kindle
       the Inner Flame no se resuelven aquí.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;
  if (typeof window !== 'undefined' && window.WOW) return;

  const VERSION = 'rules-wow 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = c => String((c && (c.oracle || c.en || c.oracle_en || c.text)) || '');
  const nameOf = x => {
    try { return typeof cardName === 'function' ? cardName(x && x.card ? x.card : x) : ((x && (x.name || (x.card && x.card.name))) || ''); }
    catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; }
  };
  const who = P => (G && P === G.you) ? 'you' : 'ai';
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, w) => { try { if (typeof logLine === 'function') logLine(s, w); } catch (e) {} };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const isCrea = x => {
    try { return typeof isCreature === 'function' ? isCreature(x) : !!(x && x.card && x.card.creature && !x.card.land); }
    catch (e) { return !!(x && x.card && x.card.creature && !x.card.land); }
  };
  const cardOfN = n => { try { return typeof cardOfSafe === 'function' ? cardOfSafe(n) : (typeof cardOf === 'function' ? cardOf(n) : null); } catch (e) { return null; } };
  const pwX = x => { try { return typeof pwOf === 'function' ? pwOf(x) : (Number(x && x.pow) || 0); } catch (e) { return Number(x && x.pow) || 0; } };
  const thX = x => { try { return typeof thOf === 'function' ? thOf(x) : (Number(x && x.tou) || 0); } catch (e) { return Number(x && x.tou) || 0; } };
  const valX = x => Number((x && x.card && x.card.cmc) || 0);
  const cap = s => String(s || '').replace(/^\s*([a-z])/, (m, c) => c.toUpperCase());
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const numOf = w => {
    const s = low(w);
    if (/^\d+$/.test(s)) return Number(s);
    return NUM[s] == null ? 1 : NUM[s];
  };
  const COLOR = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
  const addCtr = (x, n) => { try { if (typeof addCtr === 'function') return addCtr(x, n); } catch (e) {} if (x) x.ctr = (x.ctr || 0) + (Number(n) || 0); return x; };
  const refresh = () => paint();
  /* ¿puede el jugador humano abrir el selector web? (la IA resuelve sola) */
  const canAskSelect = P => {
    try {
      return !!(typeof window !== 'undefined' && window.SELECT && window.SELECT.available
        && window.SELECT.available() && window.SELECT.human && window.SELECT.human(P));
    } catch (e) { return false; }
  };
  const typeTagOf = c => {
    const ty = low((c && (c.type || (c.card_faces && c.card_faces[0] && c.card_faces[0].type))) || '');
    if (/creature/.test(ty)) return 'creature';
    if (/planeswalker/.test(ty)) return 'planeswalker';
    if (/land/.test(ty)) return 'land';
    if (/artifact/.test(ty)) return 'artifact';
    if (/enchantment/.test(ty)) return 'enchantment';
    return 'other';
  };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rw.forageGy': 'Forage: se exilian tres cartas del cementerio.',
        'rw.forageFood': 'Forage: se sacrifica una Comida.',
        'rw.valiant': 'Valiant de {c}: {e}',
        'rw.reveal': '{p} revela su mano.',
        'rw.discardChosen': '{c}: se descarta {d}.',
        'rw.conspire': '{c}: conspire; se giran {a} y {b}.',
        'rw.conspireCopy': 'Copia de {c}: el hechizo se resuelve otra vez.',
        'rw.changelingToken': 'Ficha 1/1 incolora Shapeshifter con cambiante.',
        'rw.atemsis': 'Atemsis: {n} valores de maná distintos en la mano.',
        'rw.food': 'Se crea una ficha de Comida.'
      });
      Object.assign(I18N.en, {
        'rw.forageGy': 'Forage: exile three cards from the graveyard.',
        'rw.forageFood': 'Forage: sacrifice a Food.',
        'rw.valiant': 'Valiant of {c}: {e}',
        'rw.reveal': '{p} reveals their hand.',
        'rw.discardChosen': '{c}: {d} is discarded.',
        'rw.conspire': '{c}: conspire; tap {a} and {b}.',
        'rw.conspireCopy': 'Copy of {c}: the spell resolves again.',
        'rw.changelingToken': '1/1 colorless Shapeshifter token with changeling.',
        'rw.atemsis': 'Atemsis: {n} different mana values in hand.',
        'rw.food': 'Create a Food token.'
      });
      Object.assign(I18N.fr, {
        'rw.forageGy': 'Forage : exilez trois cartes du cimetière.',
        'rw.forageFood': 'Forage : sacrifiez une Nourriture.',
        'rw.valiant': 'Vaillance de {c} : {e}',
        'rw.reveal': '{p} révèle sa main.',
        'rw.discardChosen': '{c} : {d} est défaussée.',
        'rw.conspire': '{c} : conspiration ; on engage {a} et {b}.',
        'rw.conspireCopy': 'Copie de {c} : le sort se résout encore.',
        'rw.changelingToken': 'Jeton 1/1 incolore Shapeshifter avec changeling.',
        'rw.atemsis': 'Atemsis : {n} valeurs de mana différentes en main.',
        'rw.food': 'Créer un jeton Nourriture.'
      });
    }
  } catch (e) {}

  /* ============================================================
     0 · UTILIDADES COMUNES
     ============================================================ */
  const ALL_TYPES = 'Advisor, Aetherborn, Angel, Ape, Archer, Artificer, Assassin, Assembly-Worker, Avatar, ' +
    'Badger, Barbarian, Basilisk, Bat, Bear, Beast, Bird, Boar, Cat, Centaur, Chimera, Cleric, Construct, ' +
    'Crab, Crocodile, Cyclops, Demon, Dinosaur, Djinn, Dog, Dragon, Drake, Dwarf, Efreet, Elder, Elemental, ' +
    'Elephant, Elf, Faerie, Fish, Fox, Frog, Giant, Gnome, Goat, Goblin, God, Golem, Gorgon, Horror, Horse, ' +
    'Human, Hydra, Illusion, Imp, Insect, Jellyfish, Kavu, Kirin, Kithkin, Knight, Kraken, Leech, Leviathan, ' +
    'Lizard, Merfolk, Minotaur, Monk, Moonfolk, Mouse, Myr, Naga, Nightmare, Noble, Octopus, Ogre, Ooze, Orc, ' +
    'Pegasus, Phoenix, Plant, Praetor, Rat, Rogue, Salamander, Samurai, Saproling, Satyr, Scarecrow, Sculpture, ' +
    'Serpent, Shade, Shapeshifter, Shaman, Siren, Skeleton, Slith, Sliver, Soldier, Sphinx, Spider, Spirit, ' +
    'Squid, Squirrel, Starfish, Surrakar, Thrull, Treefolk, Troll, Turtle, Unicorn, Vampire, Vedalken, ' +
    'Wall, Warlock, Warrior, Weird, Werewolf, Whale, Wizard, Wolf, Wombat, Worm, Wraith, Wurm, Yeti, Zombie';

  const typeHead = s => String(s || '').split(/\s*[—–]\s*/)[0].trim() || 'Creature';
  const typeHas = (x, word) => {
    const c = x && (x.card || x);
    return new RegExp('\\b' + String(word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i')
      .test(String((c && c.type) || ''));
  };
  const cardColors = card => {
    const out = new Set();
    const add = v => {
      if (v == null) return;
      String(v).split(/[,\s]+/).forEach(part => {
        const s = part.toUpperCase();
        if (s.length === 1 && 'WUBRG'.includes(s)) out.add(s);
        else if (COLOR[low(part)]) out.add(COLOR[low(part)]);
      });
    };
    const ci = card && (card.ci || card.colors);
    if (Array.isArray(ci)) ci.forEach(add);
    else if (typeof ci === 'string') {
      if (/^[WUBRG]{1,5}$/i.test(ci)) ci.split('').forEach(add); else add(ci);
    }
    const mana = String((card && (card.mana || card.mana_cost)) || '');
    (mana.match(/\{[^}]+\}/g) || []).forEach(s => String(s).toUpperCase().split('/').forEach(p => {
      const k = p.replace(/[{}]/g, '');
      if (k.length === 1 && 'WUBRG'.includes(k)) out.add(k);
    }));
    return out;
  };
  const intersects = (a, b) => { let ok = false; a.forEach(v => { if (b.has(v)) ok = true; }); return ok; };

  function drawCards(P, n) {
    if (!P) return 0;
    let got = 0;
    for (let i = 0; i < (n | 0); i++) {
      if (!(P.lib || []).length) break;
      const nm = P.lib.shift();
      if (nm == null) continue;
      P.hand = P.hand || [];
      P.hand.push(nm);
      got++;
    }
    return got;
  }

  function gainLifeWow(P, n) {
    if (!P || !(n > 0)) return;
    try {
      if (window.RULES && typeof window.RULES.gainLife === 'function') { window.RULES.gainLife(P, n); return; }
    } catch (e) {}
    P.life = (P.life || 0) + n;
  }

  function scryNow(P, n) {
    if (!P) return;
    try {
      if (window.RULES && typeof window.RULES.applyScry === 'function') {
        window.RULES.applyScry(P, 'scry', n, 'Valiant', true);
        return;
      }
    } catch (e) {}
    /* sin la capa de scry: se deja la carta de arriba como está */
  }

  function spawnTokenWow(P, spec) {
    if (!P || typeof spawnToken !== 'function') return null;
    try { return spawnToken(P, spec); } catch (e) { return null; }
  }
  function spawnFood(P) {
    const t = spawnTokenWow(P, { name: 'Food', creature: false, artifact: true, cols: [], pt: null, kw: [] });
    if (t && t.card) t.card = Object.assign({}, t.card, { oracle: '{2}, {T}, Sacrifice this token: You gain 3 life.', food: true });
    log(T('rw.food'), who(P));
    return t;
  }

  /* ============================================================
     1 · CHANGELING
     ============================================================ */
  function hasChangeling(card) {
    if (!card) return false;
    const kw = (card.kw || []).map(low);
    if (kw.includes('changeling')) return true;
    return /\bchangeling\b/i.test(txtOf(card));
  }
  function grantsAllTypes(perm) {
    if (!perm || !perm.card) return false;
    const P = ownerOfPerm(perm);
    if (!P) return false;
    return (P.bf || []).some(e => {
      if (!e || e === perm || !e.card) return false;
      const o = txtOf(e.card);
      if (e.equipTo === perm.id && /equipped creature[^.]*is all creature types/i.test(o)) return true;
      if ((e.attachTo === perm.id || e.attached === perm) && /enchanted creature[^.]*is all creature types/i.test(o)) return true;
      return false;
    });
  }
  function ownerOfPerm(perm) {
    try { if (typeof ownerOf === 'function') return ownerOf(perm); } catch (e) {}
    if (G && G.you && (G.you.bf || []).indexOf(perm) >= 0) return G.you;
    if (G && G.ai && (G.ai.bf || []).indexOf(perm) >= 0) return G.ai;
    return null;
  }
  function syncPerm(perm) {
    if (!perm || !perm.card) return perm;
    let raw = String(perm.card.type || '');
    if (perm._wowOutType == null || raw !== perm._wowOutType) perm._wowInType = raw;
    const base = perm._wowInType || raw;
    if (perm._wowNoTypes && perm._wowNoTypesTurn !== (G.turnNo || 0)) perm._wowNoTypes = false;
    const chang = hasChangeling(perm.card) || grantsAllTypes(perm);
    let out = base;
    if (perm._wowNoTypes) out = typeHead(base);
    else if (chang) out = typeHead(base) + ' \u2014 ' + ALL_TYPES;
    if (out !== raw) {
      perm.card = Object.assign({}, perm.card, { type: out });
      try { perm.type = out; } catch (e) {}
      perm._wowOutType = out;
    } else {
      perm._wowOutType = raw;
    }
    if (hasChangeling(perm.card) && !perm._wowChangKw) {
      const kw = (perm.card.kw || []).slice();
      if (kw.map(low).indexOf('changeling') < 0) {
        kw.push('changeling');
        perm.card = Object.assign({}, perm.card, { kw: kw });
      }
      perm._wowChangKw = true;
    }
    return perm;
  }
  function syncAll() {
    [G && G.you, G && G.ai].forEach(P => {
      if (!P) return;
      (P.bf || []).forEach(x => { try { syncPerm(x); } catch (e) {} });
    });
  }
  function markNoCreatureTypes(perm) {
    if (!perm) return;
    perm._wowNoTypes = true;
    perm._wowNoTypesTurn = G.turnNo || 0;
    syncPerm(perm);
  }
  function makeChangelingToken(P, owner) {
    const target = owner || P;
    const t = spawnTokenWow(target, { name: 'Shapeshifter', creature: true, cols: [], pt: { p: 1, t: 1 }, kw: ['changeling'] });
    if (!t) return null;
    if (t.card) {
      const kw = (t.card.kw || []).slice();
      if (kw.map(low).indexOf('changeling') < 0) kw.push('changeling');
      t.card = Object.assign({}, t.card, { kw: kw, oracle: 'Changeling', creature: true });
      t._wowInType = 'Token Creature';
      t._wowOutType = null;
      syncPerm(t);
    }
    log(T('rw.changelingToken'), who(target));
    return t;
  }
  function namelessInversion(P, target) {
    if (!P) return false;
    let tg = target || null;
    if (!tg) {
      if (canAskSelect(P)) {
        const pool = [];
        [G.you, G.ai].forEach(Q => {
          if (!Q) return;
          (Q.bf || []).forEach(x => { if (x && x.card && isCrea(x)) pool.push({ x: x, side: Q === P ? 'mine' : 'theirs' }); });
        });
        if (!pool.length) return false;
        pool.sort((a, b) => (pwX(b.x) + thX(b.x)) - (pwX(a.x) + thX(a.x)));
        const options = pool.map(o => ({
          id: o.x.id, perm: o.x, label: nameOf(o.x), sub: pwX(o.x) + '/' + thX(o.x) + ' · ' + (o.x.card.type || ''),
          tag: 'creature', side: o.side, power: pwX(o.x), value: pwX(o.x) + thX(o.x), tip: cardName(o.x.card)
        }));
        window.SELECT.open({
          title: 'Nameless Inversion', sub: 'Elige una criatura: +3/-3 y pierde todos los tipos de criatura hasta el final del turno.',
          options: options, min: 1, max: 1,
          onPick: so => { if (so[0] && so[0].perm) { namelessInversion(P, so[0].perm); refresh(); } },
          onSkip: () => refresh()
        });
        return true;
      }
      const foe = (P === G.you ? G.ai : G.you);
      let pool = [];
      try { pool = typeof bestTargets === 'function' ? (bestTargets(P, 'foe') || []) : []; } catch (e) { pool = []; }
      if (!pool.length && foe) pool = (foe.bf || []).filter(isCrea);
      pool = pool.filter(isCrea);
      pool.sort((a, b) => {
        const ka = thX(a) <= 3 ? 1 : 0, kb = thX(b) <= 3 ? 1 : 0;
        if (ka !== kb) return kb - ka;
        return pwX(b) - pwX(a);
      });
      tg = pool[0] || null;
    }
    if (!tg) return false;
    tg.a = (tg.a || 0) + 3;
    tg.b = (tg.b || 0) - 3;
    tg.tempBoostP = (tg.tempBoostP || 0) + 3;
    tg.tempBoostT = (tg.tempBoostT || 0) - 3;
    markNoCreatureTypes(tg);
    log('Nameless Inversion: ' + nameOf(tg) + ' gets +3/-3 and loses all creature types.', who(P));
    return true;
  }
  function copyOmniFrom(P, perm, src) {
    if (!P || !perm || !src || !src.card) return false;
    const kw = ((src.card.kw) || []).slice();
    if (kw.map(low).indexOf('changeling') < 0) kw.push('changeling');
    perm.card = Object.assign({}, src.card, {
      kw: kw,
      oracle: txtOf(src.card) + '\nChangeling.',
      creature: true
    });
    perm.pow = src.pow;
    perm.tou = src.tou;
    perm._wowInType = typeHead(src.card.type);
    perm._wowOutType = null;
    syncPerm(perm);
    log(nameOf(perm) + ': enters as a copy of ' + nameOf(src) + ' with changeling.', who(P));
    return true;
  }
  function omniCopy(P, perm) {
    if (!perm || !perm.card) return false;
    if (!/enter as a copy of any creature/i.test(txtOf(perm.card)) || perm._wowCopied) return false;
    perm._wowCopied = true;
    const pool = [];
    [G.you, G.ai].forEach(Q => {
      if (!Q) return;
      (Q.bf || []).forEach(x => { if (x && x !== perm && isCrea(x)) pool.push({ x: x, side: Q === P ? 'mine' : 'theirs' }); });
    });
    if (!pool.length) return false;
    pool.sort((a, b) => (pwX(b.x) + thX(b.x)) - (pwX(a.x) + thX(a.x)));
    if (canAskSelect(P)) {
      const options = pool.map(o => ({
        id: o.x.id, perm: o.x, label: nameOf(o.x), sub: pwX(o.x) + '/' + thX(o.x) + ' · ' + (o.x.card.type || ''),
        tag: 'creature', side: o.side, power: pwX(o.x), value: pwX(o.x) + thX(o.x)
      }));
      window.SELECT.open({
        title: 'Omni-Changeling', sub: 'Elige una criatura: entra como copia con cambiante.', options: options,
        min: 1, max: 1,
        onPick: so => { if (so[0] && so[0].perm) copyOmniFrom(P, perm, so[0].perm); refresh(); },
        onSkip: () => refresh()
      });
      return true;
    }
    return copyOmniFrom(P, perm, pool[0].x);
  }

  /* ============================================================
     2 · ADAMANT
     ============================================================ */
  const ADAMANT_RX = /adamant\s*[—–-]\s*(?:when this creature enters,\s*)?if at least three (?:([a-z]+) mana|mana of the same color) was spent to cast (?:this spell|it),?\s*([^.\n]+)\.?/gi;

  function adamantInfo(card) {
    const text = txtOf(card);
    const m = text.match(/adamant\s*[—–-]\s*(?:when this creature enters,\s*)?if at least three ([a-z]+) mana was spent to cast (?:this spell|it),?\s*([^.\n]+)/i);
    if (m) return { color: COLOR[low(m[1])] || null, effect: m[2].trim(), same: false };
    const s = text.match(/adamant\s*[—–-]\s*(?:when this creature enters,\s*)?if at least three mana of the same color was spent to cast (?:this spell|it),?\s*([^.\n]+)/i);
    if (s) return { color: null, effect: s[1].trim(), same: true };
    return null;
  }
  function adamantMet(info, spent) {
    if (!info) return false;
    const s = spent || {};
    if (info.same) return ['W', 'U', 'B', 'R', 'G'].some(c => (s[c] || 0) >= 3);
    if (!info.color) return false;
    return (s[info.color] || 0) >= 3;
  }
  function adamantEligible(text, spent) {
    const o = String(text || '');
    let good = false;
    ADAMANT_RX.lastIndex = 0;
    let m;
    while ((m = ADAMANT_RX.exec(o))) {
      const same = /same color/i.test(m[0]);
      const info = { same: same, color: same ? null : (COLOR[low(m[1])] || null) };
      if (adamantMet(info, spent)) good = true;
    }
    return good;
  }
  function stripAdamant(text) {
    return String(text || '').replace(ADAMANT_RX, '').replace(/\s{2,}/g, ' ').replace(/\n{2,}/g, '\n').trim();
  }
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
        const i = a.units.findIndex(u => !col || unitPays(u, col));
        if (i < 0) return;
        if (!best || a.units[i].length < best.u.length) best = { a: a, i: i, u: a.units[i] };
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
  function addKwTemp(perm, k) {
    if (!perm || !perm.card || !k) return;
    const own = ((perm.card.kw) || []).slice();
    if (own.map(low).indexOf(low(k)) >= 0) return;
    own.push(k);
    perm.card = Object.assign({}, perm.card, { kw: own });
    perm.tempKw = (perm.tempKw || []).concat([k]);
  }
  function addPump(perm, p, t) {
    if (!perm) return;
    perm.a = (perm.a || 0) + p;
    perm.b = (perm.b || 0) + t;
    perm.tempBoostP = (perm.tempBoostP || 0) + p;
    perm.tempBoostT = (perm.tempBoostT || 0) + t;
  }
  function pickOwnFightTarget(P) {
    let tg = null;
    try { tg = (bestTargets(P, 'self') || [])[0]; } catch (e) {}
    if (!tg) tg = (P.bf || []).filter(isCrea).sort((a, b) => pwX(b) - pwX(a))[0];
    return tg || null;
  }
  function rewriteAdamant(P, card) {
    const o = txtOf(card);
    if (!/\badamant\b/i.test(o)) return null;
    const spent = (G && G._wowLastSpent) || {};
    const before = [];
    const after = [];
    let slaying = 0;
    ADAMANT_RX.lastIndex = 0;
    let text = o.replace(ADAMANT_RX, function (all, colorWord, effRaw) {
      const eff = String(effRaw || '').trim();
      const e = low(eff);
      const same = /same color/i.test(all);
      const good = adamantMet({ same: same, color: same ? null : (COLOR[low(colorWord)] || null) }, spent);
      if (/enters with (?:a|an|one|two|three|\d+) \+1\/\+1 counters? on it/i.test(e)) return '';
      if (/^draw (?:a|one|two|three|four|five|\d+) cards?$/i.test(e)) {
        return good ? 'Draw ' + eff.replace(/^draw\s+/i, '') + '.' : '';
      }
      if (/^mill (?:a|one|two|three|four|five|\d+) cards?$/i.test(e)) return good ? cap(eff) + '.' : '';
      if (/create a food token/i.test(e)) { if (good) after.push(() => spawnFood(P)); return ''; }
      if (/gains indestructible until end of turn/i.test(e)) {
        if (good) before.push(() => { const tg = pickOwnFightTarget(P); if (tg) addKwTemp(tg, 'indestructible'); });
        return '';
      }
      if (/you gain 1 life for each creature you control/i.test(e)) {
        if (good) after.push(() => gainLifeWow(P, (P.bf || []).filter(isCrea).length));
        return '';
      }
      if (/deals \d+ damage to that creature'?s controller/i.test(e)) {
        if (good) after.push(() => {
          const foe = (P === G.you ? G.ai : G.you);
          if (foe) {
            foe.life = (foe.life || 0) - 3;
            log(nameOf(card) + ': 3 damage to ' + (foe === G.you ? 'you' : 'AI') + '.', who(P));
            try { if (typeof checkLife === 'function') checkLife(); } catch (err) {}
          }
        });
        return '';
      }
      if (/creatures you control gain vigilance until end of turn/i.test(e)) {
        if (good) after.push(() => { (P.bf || []).filter(isCrea).forEach(x => addKwTemp(x, 'vigilance')); });
        return '';
      }
      if (/it deals (\d+) damage instead/i.test(e)) {
        const n = +(e.match(/it deals (\d+) damage instead/i) || [])[1] || 0;
        if (good && n) slaying = n;
        return '';
      }
      if (/scry (\d+)/i.test(e)) {
        const n = +(e.match(/scry (\d+)/i) || [])[1] || 1;
        if (good) after.push(() => scryNow(P, n));
        return '';
      }
      if (/instead return those cards/i.test(e)) return '';
      return good ? cap(eff) + '.' : '';
    });
    if (slaying) text = text.replace(/deals 3 damage/i, 'deals ' + slaying + ' damage');
    text = text.replace(/\s{2,}/g, ' ').replace(/\n{2,}/g, '\n').trim();
    return { card: Object.assign({}, card, { oracle: text, oracle_en: text, en: text }), before: before, after: after, empty: !text };
  }

  /* ============================================================
     3 · FORAGE
     ============================================================ */
  function forageInfo(card) {
    const o = txtOf(card);
    if (!/\bforage\b/i.test(o)) return null;
    const etb = o.match(/(?:when|whenever) this creature enters,\s*you may forage\.?\s*(?:if|when) you do,\s*([^\n]+)/i);
    if (etb) {
      const effect = etb[1].replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      return { kind: 'etb', effect: effect };
    }
    if (/at the beginning of combat on your turn,\s*you may forage/i.test(o)) return { kind: 'combat' };
    const cost = o.match(/as an additional cost to cast this spell,\s*forage(?: or pay ((?:\{[^}]+\})+))?/i);
    if (cost) return { kind: 'cost', pay: cost[1] || null };
    const ab = o.match(/(?:\{[^}]+\}(?:,\s*)?)*forage[^:]*:/i);
    if (ab) return { kind: 'ability' };
    return { kind: 'other' };
  }
  function foodOf(P) {
    return ((P && P.bf) || []).find(x => {
      if (!x || !x.card) return false;
      const nm = low(x.card.name), ty = low(x.card.type), o = low(txtOf(x.card));
      if (nm === 'food') return true;
      if (/\bfood\b/.test(ty) && /(artifact|token)/.test(ty)) return true;
      return /sacrifice this (?:token|artifact): you gain 3 life/.test(o) && /\bfood\b/.test(nm + ' ' + ty);
    }) || null;
  }
  function canForage(P) {
    if (!P) return false;
    if ((P.gy || []).length >= 3) return true;
    return !!foodOf(P);
  }
  function fireForageTriggers(P) {
    if (!P || G._wowForageFire) return;
    G._wowForageFire = true;
    try {
      (P.bf || []).slice().forEach(x => {
        if (!x || !x.card) return;
        const m = txtOf(x.card).match(/whenever you forage,\s*([^\n]+)/i);
        if (!m) return;
        const eff = m[1].replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
        const cm = eff.match(/put (a|an|one|two|three|four|\d+) \+1\/\+1 counters? on this creature/i);
        if (cm) addCtr(x, numOf(cm[1]));
        else { try { aplBase(P, Object.assign({}, x.card, { oracle: eff }), nameOf(x.card), true); } catch (e) {} }
        log(nameOf(x) + ': whenever you forage.', who(P));
      });
    } finally { G._wowForageFire = false; }
  }
  function fireFoodSacTriggers(P) {
    (P.bf || []).forEach(x => {
      if (!x || !x.card) return;
      if (!/whenever you sacrifice one or more foods/i.test(txtOf(x.card))) return;
      if (/create a 1\/1 green squirrel creature token/i.test(txtOf(x.card))) {
        spawnTokenWow(P, { name: 'Squirrel', creature: true, cols: ['G'], pt: { p: 1, t: 1 }, kw: [] });
      }
    });
  }
  function openForageSelect(P, cb) {
    if (!canAskSelect(P) || !window.SELECT) { if (cb) cb(false); return null; }
    const gy = P.gy || [];
    const food = foodOf(P);
    const options = gy.map((nm, i) => {
      const c = cardOfN(nm) || {};
      return { id: i, nm: nm, label: nm, sub: (c.type || '') + ' · MV ' + (Number(c.cmc) || 0),
        tag: typeTagOf(c), side: 'mine', value: Number(c.cmc) || 0, img: c.sm || '' };
    });
    if (food) options.push({ id: 'food', food: true, label: 'Sacrifice a Food', sub: nameOf(food), tag: 'other', side: 'mine', value: -1 });
    if (!options.length) { if (cb) cb(false); return null; }
    return window.SELECT.open({
      title: 'Forage', sub: 'Exilia tres cartas de tu cementerio o sacrifica una Comida.', options: options,
      min: 1, max: 3, allowSkip: true, skipLabel: 'Cancelar',
      totalFn: so => so.length === 1 && so[0].food ? 'Sacrifice a Food' : ('Exiliar ' + so.length + '/3'),
      validate: so => (so.length === 1 && !!so[0].food) || (so.length === 3 && so.every(o => !o.food && o.nm)),
      ai: opts => {
        const foods = opts.map((o, i) => ({ o: o, i: i })).filter(x => x.o.food);
        const cards = opts.map((o, i) => ({ o: o, i: i })).filter(x => !x.o.food)
          .sort((a, b) => (Number(a.o.value) || 0) - (Number(b.o.value) || 0));
        if (cards.length >= 3) return cards.slice(0, 3).map(x => x.i);
        if (foods.length) return [foods[0].i];
        return [];
      },
      onPick: (ids, so) => {
        if (so.length === 1 && so[0].food) G._wowForageFood = true;
        else G._wowForagePick = so.map(o => o.nm);
        if (cb) cb(true);
      },
      onSkip: () => { if (cb) cb(false); }
    });
  }
  function doForage(P) {
    if (!P) return false;
    const pick = G._wowForagePick;
    G._wowForagePick = null;
    const pickFood = !!G._wowForageFood;
    G._wowForageFood = false;
    if (pickFood && foodOf(P)) {
      const food = foodOf(P);
      P.bf = (P.bf || []).filter(x => x !== food);
      (P.bf || []).forEach(y => {
        if (y && y.equipTo === food.id) y.equipTo = null;
        if (y && y.attachTo === food.id) y.attachTo = null;
      });
      if (!food.token) { P.gy = P.gy || []; P.gy.push(food.name); }
      log(T('rw.forageFood'), who(P));
      fireFoodSacTriggers(P);
      fireForageTriggers(P);
      refresh();
      return true;
    }
    if (pick && pick.length) {
      const out = [];
      P.gy = (P.gy || []).filter(nm => {
        const at = pick.indexOf(nm);
        if (at >= 0) { pick.splice(at, 1); out.push(nm); return false; }
        return true;
      });
      P.exile = P.exile || [];
      out.forEach(nm => { if (nm != null) P.exile.push(nm); });
      log(T('rw.forageGy'), who(P));
      fireForageTriggers(P);
      refresh();
      return true;
    }
    if ((P.gy || []).length >= 3) {
      const gy = P.gy;
      const picks = gy.map((nm, i) => ({ i: i, cmc: Number((cardOfN(nm) || {}).cmc) || 0 }))
        .sort((a, b) => a.cmc - b.cmc || a.i - b.i).slice(0, 3);
      const chosen = {};
      picks.forEach(p => { chosen[p.i] = true; });
      const out = [];
      P.gy = gy.filter((nm, i) => {
        if (chosen[i]) { out.push(nm); return false; }
        return true;
      });
      P.exile = P.exile || [];
      out.forEach(nm => { if (nm != null) P.exile.push(nm); });
      log(T('rw.forageGy'), who(P));
      fireForageTriggers(P);
      refresh();
      return true;
    }
    const food = foodOf(P);
    if (food) {
      P.bf = (P.bf || []).filter(x => x !== food);
      (P.bf || []).forEach(y => {
        if (y && y.equipTo === food.id) y.equipTo = null;
        if (y && y.attachTo === food.id) y.attachTo = null;
      });
      if (!food.token) { P.gy = P.gy || []; P.gy.push(food.name); }
      log(T('rw.forageFood'), who(P));
      fireFoodSacTriggers(P);
      fireForageTriggers(P);
      refresh();
      return true;
    }
    return false;
  }
  function applyForageReward(P, perm, effRaw) {
    const eff = String(effRaw || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!eff) return false;
    let m;
    if ((m = eff.match(/put (a|an|one|two|three|four|five|\d+) \+1\/\+1 counters? on it/i))) {
      addCtr(perm, numOf(m[1]));
      log(nameOf(perm) + ': forage, ' + numOf(m[1]) + ' +1/+1 counter(s).', who(P));
      return true;
    }
    if (/return target permanent card from your graveyard to your hand/i.test(eff)) {
      const gy = P.gy || [];
      let bestI = -1, bestCmc = -1;
      gy.forEach((nm, i) => {
        const c = cardOfN(nm);
        if (!c) return;
        const type = String(c.type || '');
        if (/\binstant\b|\bsorcery\b/i.test(type)) return;
        const cmc = Number(c.cmc) || 0;
        if (cmc > bestCmc) { bestCmc = cmc; bestI = i; }
      });
      if (bestI < 0) return false;
      const nm = gy.splice(bestI, 1)[0];
      P.hand = P.hand || [];
      P.hand.push(nm);
      log(nameOf(perm) + ': forage, ' + nm + ' returns to hand.', who(P));
      return true;
    }
    if ((m = eff.match(/draw (a|an|one|two|three|four|five|\d+) cards?/i))) {
      const n = numOf(m[1]);
      drawCards(P, n);
      log(nameOf(perm) + ': forage, draw ' + n + '.', who(P));
      return true;
    }
    try { return aplBase(P, Object.assign({}, perm && perm.card, { oracle: eff + '.' }), nameOf(perm), true); }
    catch (e) { return false; }
  }

  /* ============================================================
     4 · VALIANT
     ============================================================ */
  function valiantInfo(card) {
    const o = txtOf(card);
    const m = o.match(/valiant\s*[—–-]\s*whenever this creature becomes the target of a spell or ability you control for the first time each turn,\s*([^\n]+)/i);
    if (!m) return null;
    return { effect: m[1].replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() };
  }
  function applyValiantEffect(P, perm, effRaw) {
    const eff = String(effRaw || '').trim();
    if (!eff) return false;
    let m;
    if (/exile the top card of your library/i.test(eff)) {
      try {
        if (window.RULES_SETS9 && typeof window.RULES_SETS9.exileTop === 'function') {
          window.RULES_SETS9.exileTop(P, 1, false);
        } else if ((P.lib || []).length) {
          P.exile = P.exile || [];
          P.exile.push(P.lib.shift());
        }
      } catch (e) {}
      log(T('rw.valiant', { c: nameOf(perm), e: 'exile top' }), who(P));
      return true;
    }
    if ((m = eff.match(/mice you control get \+(\d+)\/\+(\d+) until end of turn/i))) {
      const p = +m[1] || 0, t = +m[2] || 0;
      syncAll();
      (P.bf || []).forEach(x => { if (x && x.card && isCrea(x) && typeHas(x, 'mouse')) addPump(x, p, t); });
      log(T('rw.valiant', { c: nameOf(perm), e: 'Mice +' + p + '/+' + t }), who(P));
      return true;
    }
    if ((m = eff.match(/put (a|an|one|two|three|\d+) \+1\/\+1 counters? on it/i))) {
      addCtr(perm, numOf(m[1]));
      log(T('rw.valiant', { c: nameOf(perm), e: '+' + numOf(m[1]) + '/+' + numOf(m[1]) + ' counter' }), who(P));
      return true;
    }
    if (/tap target creature an opponent controls/i.test(eff)) {
      const foe = (P === G.you ? G.ai : G.you);
      const pool = ((foe && foe.bf) || []).filter(isCrea).sort((a, b) => pwX(b) - pwX(a));
      if (pool[0]) pool[0].tapped = true;
      log(T('rw.valiant', { c: nameOf(perm), e: 'tap foe creature' }), who(P));
      return true;
    }
    if ((m = eff.match(/it gets \+(\d+)\/\+(\d+)(?: and gains [^.]*?)? until end of turn/i))) {
      const p = +m[1] || 0, t = +m[2] || 0;
      addPump(perm, p, t);
      if (/gains first strike until end of turn/i.test(eff)) addKwTemp(perm, 'first strike');
      const sm = eff.match(/scry (\d+)/i);
      if (sm) scryNow(P, +sm[1] || 1);
      log(T('rw.valiant', { c: nameOf(perm), e: '+' + p + '/+' + t }), who(P));
      return true;
    }
    if (/you may discard a card\.?\s*If you do, draw a card/i.test(eff)) {
      if ((P.hand || []).length) {
        try { if (typeof discardOne === 'function') discardOne(P); } catch (e) {}
        drawCards(P, 1);
      }
      log(T('rw.valiant', { c: nameOf(perm), e: 'loot' }), who(P));
      return true;
    }
    if (/look at the top five cards of your library/i.test(eff)) {
      const top = (P.lib || []).slice(0, 5);
      if (!top.length) return false;
      P.lib = P.lib.slice(top.length);
      let bestI = -1, bestCmc = -1;
      top.forEach((nm, i) => {
        const c = cardOfN(nm);
        if (!c || !c.creature) return;
        const cmc = Number(c.cmc) || 0;
        if (cmc <= 3 && cmc >= bestCmc) { bestCmc = cmc; bestI = i; }
      });
      if (bestI >= 0) {
        const pick = top.splice(bestI, 1)[0];
        const canField = (function () {
          if (/if it's your turn/i.test(eff)) {
            if (P === G.you) return G.turn === 'you' || G.turn == null;
            return G.turn !== 'you';
          }
          return true;
        })();
        if (canField) {
          try {
            const perm2 = (typeof instantiate === 'function') ? instantiate(pick, false, P.deck) : null;
            if (perm2) { perm2.summoning = true; (P.bf = P.bf || []).push(perm2); syncPerm(perm2); }
            else { P.hand = P.hand || []; P.hand.push(pick); }
          } catch (e) { P.hand = P.hand || []; P.hand.push(pick); }
        } else {
          P.hand = P.hand || [];
          P.hand.push(pick);
        }
      }
      top.forEach(nm => P.lib.push(nm));
      log(T('rw.valiant', { c: nameOf(perm), e: 'look top 5' }), who(P));
      return true;
    }
    log(T('rw.valiant', { c: nameOf(perm), e: eff }), who(P));
    return false;
  }
  function triggerValiant(P, perm) {
    if (!P || !perm || !perm.card) return false;
    const info = valiantInfo(perm.card);
    if (!info) return false;
    const turn = G.turnNo || 0;
    if (perm._wowValiantTurn === turn) return false;
    perm._wowValiantTurn = turn;
    G._wowValiantBusy = true;
    try { applyValiantEffect(P, perm, info.effect); } finally { G._wowValiantBusy = false; }
    return true;
  }
  function valiantTargetsFor(P, card) {
    if (!P || !card || G._wowValiantBusy) return [];
    const o = txtOf(card);
    if (!/\btarget\b/i.test(o)) return [];
    if (/this creature becomes the target/i.test(o)) return [];
    const own = (P.bf || []).filter(isCrea);
    if (!own.length) return [];
    let spec = null;
    try { spec = typeof targetSpecOf === 'function' ? targetSpecOf(o) : null; } catch (e) {}
    const side = spec && spec.side;
    let pool = [];
    if (side === 'you') pool = own;
    else if (!side) {
      const helpful = /gets? \+|put .*counter|gains? |regenerate|enchant creature|fights/i.test(o)
        && !/destroy|exile|deals? \d+ damage|sacrifices?|opponent controls|you don't control/i.test(o);
      if (helpful) pool = own;
    }
    if (!pool.length) return [];
    if (G._manualTarget && pool.indexOf(G._manualTarget) >= 0) return [G._manualTarget];
    let tg = null;
    try { tg = (bestTargets(P, 'self') || [])[0]; } catch (e) {}
    if (!tg || pool.indexOf(tg) < 0) tg = pool.slice().sort((a, b) => pwX(b) - pwX(a))[0];
    return tg ? [tg] : [];
  }

  /* ============================================================
     5 · REVEAL THEIR HAND
     ============================================================ */
  function syncTurnMarks() {
    if (!G || !G.you || !G.ai) return;
    const turn = G.turnNo || 0;
    if (G._wowTurnMark !== turn) {
      G._wowTurnMark = turn;
      G._wowTurnLife = { you: G.you.life, ai: G.ai.life };
    }
  }
  function playerLostLife(foe) {
    if (!foe) return false;
    const key = foe === G.you ? 'you' : 'ai';
    let mark = G._lifeMark;
    if (!mark || typeof mark[key] !== 'number') {
      syncTurnMarks();
      mark = G._wowTurnLife || {};
    }
    return typeof mark[key] === 'number' && foe.life < mark[key];
  }
  function revealTheirHandChooseNonland(P, foe) {
    if (!foe) return null;
    let bestI = -1, bestScore = -1;
    (foe.hand || []).forEach((nm, i) => {
      const c = cardOfN(nm);
      if (!c || c.land) return;
      const sc = (Number(c.cmc) || 0) * 10 + (c.creature ? 1 : 0);
      if (sc > bestScore) { bestScore = sc; bestI = i; }
    });
    if (bestI < 0) return null;
    const nm = foe.hand.splice(bestI, 1)[0];
    foe.gy = foe.gy || [];
    foe.gy.push(nm);
    return nm;
  }
  function revealHandEffect(P, foe, mode) {
    if (!P || !foe) return false;
    log(T('rw.reveal', { p: foe === G.you ? 'you' : 'AI' }), who(P));
    if (mode === 'chooseNonland') {
      const nm = revealTheirHandChooseNonland(P, foe);
      if (nm) log(T('rw.discardChosen', { c: nameOf(P), d: nm }), who(P));
      return !!nm;
    }
    try { if (typeof discardOne === 'function') discardOne(foe); } catch (e) {}
    return true;
  }
  function thoughtStalkerEffect(P, foe) {
    if (!P) return false;
    const target = foe || (P === G.you ? G.ai : G.you);
    if (!target) return false;
    if (playerLostLife(target) && canAskSelect(P) && window.SELECT) {
      log(T('rw.reveal', { p: target === G.you ? 'you' : 'AI' }), who(P));
      const options = (target.hand || []).map((nm, i) => {
        const c = cardOfN(nm) || {};
        return { id: i, idx: i, label: nm, sub: (c.type || '') + ' · MV ' + (Number(c.cmc) || 0),
          tag: typeTagOf(c), side: 'theirs', dis: !!c.land, value: Number(c.cmc) || 0, img: c.sm || '' };
      });
      if (!options.some(o => !o.dis)) return false;
      window.SELECT.open({
        title: 'Mano revelada de ' + nameOf(target), sub: 'Elige una carta que no sea tierra: se descarta.', options: options,
        min: 1, max: 1,
        onPick: so => {
          const nm = so[0] && so[0].label;
          const at = (target.hand || []).indexOf(nm);
          if (at >= 0) {
            target.hand.splice(at, 1);
            target.gy = target.gy || [];
            target.gy.push(nm);
            log(T('rw.discardChosen', { c: nameOf(P), d: nm }), who(P));
          }
          refresh();
        },
        onSkip: () => refresh()
      });
      return true;
    }
    if (playerLostLife(target)) return revealHandEffect(P, target, 'chooseNonland');
    return revealHandEffect(P, target, 'discardOne');
  }
  function distinctManaValues(P) {
    const seen = {};
    ((P && P.hand) || []).forEach(nm => {
      const c = cardOfN(nm);
      if (!c) return;
      seen[Number(c.cmc) || 0] = true;
    });
    return Object.keys(seen).length;
  }
  function atemsisTrigger(P, srcName) {
    if (!P) return false;
    const n = distinctManaValues(P);
    log(T('rw.atemsis', { n: n }), who(P));
    if (n < 6) return false;
    const foe = (P === G.you ? G.ai : G.you);
    if (!foe) return false;
    log('Atemsis, All-Seeing: ' + (foe === G.you ? 'you lose' : 'AI loses') + ' the game.', who(P));
    foe.life = 0;
    try { if (typeof checkLife === 'function') checkLife(); else G.over = true; }
    catch (e) { G.over = true; }
    refresh();
    return true;
  }

  /* ============================================================
     6 · CONSPIRE
     ============================================================ */
  function conspirePool(P, card) {
    if (!P || !card) return null;
    const scheme = (P.bf || []).some(x => x && x.card && /each noncreature spell you cast has conspire/i.test(txtOf(x.card)));
    if (!scheme) return null;
    const type = String(card.type || (card.card_faces && card.card_faces[0] && card.card_faces[0].type) || '');
    const creatureSpell = card.creature === true || /^creature\b/i.test(type.trim())
      || (/\bcreature\b/i.test(type.split(/\u2014/)[0]) && !/instant|sorcery/i.test(type));
    if (creatureSpell) return null;
    const cols = cardColors(card);
    if (!cols.size) return null;
    const pool = (P.bf || []).filter(x =>
      x && x.card && isCrea(x) && !x.tapped && intersects(cardColors(x.card), cols));
    return { pool: pool, colors: cols };
  }
  function conspireInfo(P, card) {
    const info = conspirePool(P, card);
    if (!info) return null;
    if (G._wowNoConspire && G._wowNoConspire.P === P && G._wowNoConspire.name === low(card && card.name) && G._wowNoConspire.turn === G.turnNo) return null;
    const cols = info.colors;
    if (G._wowConspirePick && G._wowConspirePick.length === 2) {
      const chosen = G._wowConspirePick.map(id => (P.bf || []).find(x => x && String(x.id) === String(id))).filter(Boolean);
      if (chosen.length === 2 && chosen.every(x => !x.tapped && intersects(cardColors(x.card), cols))) {
        return { creatures: chosen, colors: Array.from(cols) };
      }
    }
    if (info.pool.length < 2) return null;
    info.pool.sort((a, b) => valX(a) - valX(b));
    return { creatures: info.pool.slice(0, 2), colors: Array.from(cols) };
  }

  /* ============================================================
     7 · ENVOLTORIOS DEL MOTOR
     ============================================================ */
  const aplBase = applySpell;

  /* pago: apuntar el color del maná gastado para adamant */
  if (typeof payMana === 'function') {
    const payBase = payMana;
    payMana = function (P, cost, extra) {
      let spent = {};
      try { spent = simulateSpend(P, cost, extra); } catch (e) { spent = {}; }
      const r = payBase.apply(this, arguments);
      try { if (r) G._wowLastSpent = spent; } catch (e) {}
      return r;
    };
  }

  /* el contador de adamant lo pone esta capa, no kickerCounters */
  if (typeof kickerCounters === 'function') {
    const kickBase = kickerCounters;
    kickerCounters = function (card) {
      try { if (card && /\badamant\b/i.test(txtOf(card))) return 0; } catch (e) {}
      return kickBase.apply(this, arguments);
    };
  }

  /* coste adicional {B} de Feed the Cycle cuando no se forrajea */
  if (typeof costOf === 'function') {
    const costBase = costOf;
    costOf = function (card) {
      const c = costBase.apply(this, arguments);
      try {
        const ex = G._wowExtraCost;
        if (ex && card && low(card.name) === ex.name) {
          const ec = costBase({ mana: ex.mana });
          c.generic = (c.generic || 0) + (ec.generic || 0);
          Object.keys(ec.colors || {}).forEach(k => { c.colors = c.colors || {}; c.colors[k] = (c.colors[k] || 0) + ec.colors[k]; });
        }
      } catch (e) {}
      return c;
    };
  }

  function handleSpecialSpell(P, card, srcName, quiet) {
    const o = txtOf(card);
    if (!o) return null;
    try { syncTurnMarks(); } catch (e) {}

    /* Nameless Inversion */
    if (/target creature gets \+3\/-3 and loses all creature types until end of turn/i.test(o)) {
      namelessInversion(P, null);
      refresh();
      return true;
    }

    /* Once and Future */
    if (/return target card from your graveyard to your hand\.?\s*put up to one other target card from your graveyard on top of your library/i.test(o)) {
      const spent = G._wowLastSpent || {};
      const good = adamantEligible(o, spent);
      const gy = P.gy || [];
      const sorted = gy.map((nm, i) => ({ nm: nm, i: i, cmc: Number((cardOfN(nm) || {}).cmc) || 0 }))
        .sort((a, b) => b.cmc - a.cmc || b.i - a.i);
      const ret = [];
      if (sorted.length) {
        const take = sorted.shift();
        P.gy.splice(P.gy.indexOf(take.nm), 1);
        P.hand = P.hand || []; P.hand.push(take.nm);
        ret.push(take.nm);
      }
      if (sorted.length) {
        const take2 = sorted.shift();
        P.gy.splice(P.gy.indexOf(take2.nm), 1);
        if (good) { P.hand = P.hand || []; P.hand.push(take2.nm); ret.push(take2.nm); }
        else { P.lib = P.lib || []; P.lib.unshift(take2.nm); }
      }
      if (card && card.name) G._wowExileSelf = { owner: P, name: card.name };
      log(nameOf(card) + ': returns ' + ret.length + ' card(s) from graveyard' + (good ? ' (adamant).' : '.'), who(P));
      refresh();
      return true;
    }

    /* At the beginning of combat / you may forage (Corpseberry) */
    if (/at the beginning of combat on your turn,\s*you may forage/i.test(o)) {
      if (canAskSelect(P)) {
        openForageSelect(P, ok => {
          if (ok && doForage(P)) log(nameOf(card) + ': forage at beginning of combat.', who(P));
          refresh();
        });
      } else if (doForage(P)) log(nameOf(card) + ': forage at beginning of combat.', who(P));
      return true;
    }

    /* Forage ETB sentence del motor (no resuelve nada aquí; lo hace applyTrigger) */
    if (/(?:when|whenever) this creature enters,\s*you may forage/i.test(o)) return true;

    /* Thought-Stalker Warlock */
    if (/reveal their hand, you choose a nonland card from it, and they discard that card/i.test(o)) {
      thoughtStalkerEffect(P, P === G.you ? G.ai : G.you);
      refresh();
      return true;
    }

    /* Camellia: contador a cada otra Ardilla */
    const sq = o.match(/put (a|an|one|two|three|\d+) \+1\/\+1 counters? on each other squirrel you control/i);
    if (sq) {
      const n = numOf(sq[1]);
      const selfName = low((card && card.name) || '');
      (P.bf || []).forEach(x => {
        if (!x || !x.card || !isCrea(x)) return;
        if (low(x.card.name) === selfName) return;
        syncPerm(x);
        if (typeHas(x, 'squirrel')) addCtr(x, n);
      });
      refresh();
      return true;
    }

    return null;
  }

  applySpell = function (P, card, srcName, quiet) {
    if (!P || !card) return aplBase.apply(this, arguments);
    try { syncTurnMarks(); } catch (e) {}

    try {
      const done = handleSpecialSpell(P, card, srcName, quiet);
      if (done === true) return true;
    } catch (e) {}

    let working = card;
    let rewrite = null;
    try { rewrite = rewriteAdamant(P, working); } catch (e) { rewrite = null; }
    if (rewrite) {
      working = rewrite.card;
      try { (rewrite.before || []).forEach(fn => { try { fn(); } catch (e) {} }); } catch (e) {}
    }

    /* quitar el coste adicional de forage del texto que ve el motor */
    try {
      let t = txtOf(working);
      let touched = false;
      const t2 = t.replace(/as an additional cost to cast this spell,\s*forage(?: or pay (?:\{[^}]+\})+)?\.?/gi, ' ');
      if (t2 !== t) { touched = true; t = t2; }
      /* fichas de cambiante: se crean aquí, no en el motor */
      const wantsChangTok = /1\/1 colorless Shapeshifter creature token with changeling/i.test(t);
      if (wantsChangTok) {
        const owner = /its controller creates/i.test(t)
          ? (((P === G.you ? G.ai : G.you).bf || []).filter(isCrea).length ? (P === G.you ? G.ai : G.you) : P)
          : P;
        G._wowChangTokOwner = owner;
        t = t.replace(/(?:its controller|you) creates? (?:a|an) 1\/1 colorless Shapeshifter creature token with changeling\.?/i, ' ')
             .replace(/create (?:a|an) 1\/1 colorless Shapeshifter creature token with changeling\.?/i, ' ');
        touched = true;
      }
      if (touched) working = Object.assign({}, working, { oracle: t.trim(), oracle_en: t.trim(), en: t.trim() });
    } catch (e) {}

    if (rewrite && rewrite.empty) {
      try { (rewrite.after || []).forEach(fn => { try { fn(); } catch (e) {} }); } catch (e) {}
      return true;
    }

    /* Valiant: el hechizo apunta a una criatura propia */
    try {
      if (!G._wowValiantBusy) {
        const targets = valiantTargetsFor(P, working);
        if (targets.length) {
          G._wowValiantBusy = true;
          try { targets.forEach(tg => triggerValiant(P, tg)); } finally { G._wowValiantBusy = false; }
        }
      }
    } catch (e) {}

    /* Conspire */
    let conspire = null;
    try { if (!G._wowConspireBusy) conspire = conspireInfo(P, working); } catch (e) { conspire = null; }
    if (conspire) {
      try {
        conspire.creatures.forEach(x => { x.tapped = true; });
        log(T('rw.conspire', { c: nameOf(working), a: nameOf(conspire.creatures[0]), b: nameOf(conspire.creatures[1]) }), who(P));
        G._wowConspireBusy = true;
      } catch (e) {}
    }

    const args = Array.prototype.slice.call(arguments);
    args[1] = working;
    let res;
    try {
      res = aplBase.apply(this, args);
    } finally {
      try { (rewrite && rewrite.after || []).forEach(fn => { try { fn(); } catch (e) {} }); } catch (e) {}
      try {
        if (G._wowChangTokOwner) {
          const owner = G._wowChangTokOwner;
          G._wowChangTokOwner = null;
          makeChangelingToken(owner, owner);
        }
      } catch (e) {}
      if (conspire) {
        try {
          log(T('rw.conspireCopy', { c: nameOf(working) }), who(P));
          const args2 = Array.prototype.slice.call(arguments);
          args2[1] = working;
          aplBase.apply(this, args2);
        } catch (e) {}
        G._wowConspireBusy = false;
      }
      try { G._wowConspirePick = null; G._wowNoConspire = null; } catch (e) {}
    }
    try { syncAll(); } catch (e) {}
    return res;
  };

  /* applyTrigger: ETB de forage, Omni-Changeling y Thought-Stalker */
  if (typeof applyTrigger === 'function') {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = trigBase.apply(this, arguments);
      try {
        if (P && perm && perm.card && kind === 'etb') {
          if (!perm._wowEtbWow) {
            perm._wowEtbWow = true;
            /* Omni-Changeling */
            if (/enter as a copy of any creature/i.test(txtOf(perm.card))) omniCopy(P, perm);
            /* Forage ETB */
            const fi = forageInfo(perm.card);
            if (fi && fi.kind === 'etb') {
              if (canAskSelect(P)) {
                openForageSelect(P, ok => {
                  if (ok && doForage(P)) { applyForageReward(P, perm, fi.effect); try { syncAll(); } catch (e) {} refresh(); }
                });
              } else if (doForage(P)) applyForageReward(P, perm, fi.effect);
            }
            /* Thought-Stalker Warlock */
            if (/reveal their hand, you choose a nonland card from it, and they discard that card/i.test(txtOf(perm.card))) {
              thoughtStalkerEffect(P, P === G.you ? G.ai : G.you);
            }
          }
        }
        if (P && kind === 'etb') syncAll();
      } catch (e) {}
      return r;
    };
  }

  /* playFromHand: coste de Feed the Cycle y contador de adamant */
  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      if (!P || asCommander || idx < 0 || !P.hand || P.hand[idx] == null) return playBase.apply(this, arguments);
      const card = cardOfN(P.hand[idx]);
      if (!card) return playBase.apply(this, arguments);
      const txt = txtOf(card);
      const costForage = txt.match(/as an additional cost to cast this spell,\s*forage(?: or pay ((?:\{[^}]+\})+))?/i);
      const inForageFlow = !!(G._wowForageFlow && G._wowForageFlow.P === P && G._wowForageFlow.idx === idx && G._wowForageFlow.turn === G.turnNo);
      if (costForage && canForage(P) && !inForageFlow && !G._wowForageAlt && canAskSelect(P)) {
        openForageSelect(P, ok => {
          if (!ok && !costForage[1]) return;
          G._wowForageFlow = { P: P, idx: idx, turn: G.turnNo };
          if (!ok) G._wowForageAlt = { name: low(card.name), turn: G.turnNo };
          try { playFromHand(P, idx, asCommander); } finally { G._wowForageFlow = null; G._wowForageAlt = null; }
        });
        return true;
      }
      let paidForage = false;
      if (costForage) {
        const alt = !!(G._wowForageAlt && G._wowForageAlt.name === low(card.name) && G._wowForageAlt.turn === G.turnNo);
        if (alt) {
          if (costForage[1]) G._wowExtraCost = { name: low(card.name), mana: costForage[1] };
        } else if (canForage(P)) { doForage(P); paidForage = true; }
        else if (costForage[1]) {
          G._wowExtraCost = { name: low(card.name), mana: costForage[1] };
        } else {
          try { if (P === G.you && typeof toast === 'function') toast(T('rw.forageGy')); } catch (e) {}
          return false;
        }
      }
      /* Conspire: elegir las dos criaturas antes de resolver (solo humano) */
      const cp = conspirePool(P, card);
      const inConspireFlow = !!(G._wowConspireFlow && G._wowConspireFlow.P === P && G._wowConspireFlow.idx === idx && G._wowConspireFlow.turn === G.turnNo);
      const skippedConspire = !!(G._wowNoConspire && G._wowNoConspire.P === P && G._wowNoConspire.name === low(card.name) && G._wowNoConspire.turn === G.turnNo);
      if (cp && cp.pool.length >= 2 && !inConspireFlow && !skippedConspire && !G._wowConspirePick && canAskSelect(P)) {
        const eligible = cp.pool.filter(x => intersects(cardColors(x.card), cp.colors));
        const options = eligible.map(x => ({
          id: x.id, perm: x, label: nameOf(x), sub: pwX(x) + '/' + thX(x) + ' · ' + (x.card.type || ''),
          tag: 'creature', side: 'mine', power: pwX(x), value: pwX(x) + thX(x)
        }));
        window.SELECT.open({
          title: 'Conspire', sub: 'Gira dos criaturas propias no giradas que compartan color con ' + nameOf(card) + ' para copiar el hechizo.',
          options: options, min: 2, max: 2, allowSkip: true, skipLabel: 'No conspirar',
          validate: so => so.length === 2 && so.every(o => o.perm && intersects(cardColors(o.perm.card), cp.colors)),
          ai: opts => opts.slice().sort((a, b) => valX(a.perm) - valX(b.perm)).slice(0, 2).map(o => opts.indexOf(o)),
          onPick: (ids, so) => {
            G._wowConspirePick = so.map(o => o.perm.id);
            G._wowConspireFlow = { P: P, idx: idx, turn: G.turnNo };
            try { playFromHand(P, idx, asCommander); } finally { G._wowConspireFlow = null; }
          },
          onSkip: () => {
            G._wowNoConspire = { P: P, name: low(card.name), turn: G.turnNo };
            G._wowConspireFlow = { P: P, idx: idx, turn: G.turnNo };
            try { playFromHand(P, idx, asCommander); } finally { G._wowConspireFlow = null; }
          }
        });
        return true;
      }
      const ids = {};
      (P.bf || []).forEach(x => { if (x) ids[x.id] = true; });
      G._wowLastSpent = null;
      G._wowExileSelf = null;
      let res = false;
      let spent = {};
      try {
        res = playBase.apply(this, arguments);
        try { spent = G._wowLastSpent || {}; } catch (e) { spent = {}; }
        if (res && /\badamant\b/i.test(txt)) {
          const good = adamantEligible(txt, spent);
          const newPerm = (P.bf || []).find(x => x && x.card && !ids[x.id] && low(x.card.name) === low(card.name));
          if (newPerm) {
            if (good && /enters with (?:a|an|one|two|three|\d+) \+1\/\+1 counters? on it/i.test(txt)) addCtr(newPerm, 1);
            newPerm.card = Object.assign({}, newPerm.card, { oracle: stripAdamant(txt) });
            syncPerm(newPerm);
          }
        }
      } finally {
        try {
          if (G._wowExtraCost && G._wowExtraCost.name === low(card.name)) G._wowExtraCost = null;
          if (G._wowExileSelf && G._wowExileSelf.owner === P) {
            const nm = G._wowExileSelf.name;
            const gi = (P.gy || []).map(x => low(x)).lastIndexOf(low(nm));
            if (gi >= 0) P.gy.splice(gi, 1);
            P.exile = P.exile || [];
            P.exile.push(nm);
            G._wowExileSelf = null;
          }
        } catch (e) {}
        G._wowLastSpent = null;
      }
      try { syncAll(); } catch (e) {}
      return res;
    };
  }

  /* Habilidad activada con coste Forage (Camellia, Thornvault) */
  if (typeof window !== 'undefined') {
    (window.ABILITY_HOOKS = window.ABILITY_HOOKS || []).push((P, perm, a) => {
      try {
        if (!P || !a || !/forage/i.test(String(a.cost || ''))) return;
        if (G._wowForageBypass) return;
        if (!canForage(P)) return false;
        doForage(P);
      } catch (e) {}
    });
  }
  function hookRulesUse() {
    if (typeof window === 'undefined' || !window.RULES || window.RULES.__wowHooked) return;
    const canBase = window.RULES.canUse;
    const useBase = window.RULES.use;
    if (typeof canBase === 'function') {
      window.RULES.canUse = function (P, perm, a) {
        try {
          if (a && /forage/i.test(String(a.cost || '')) && !G._wowForageBypass && !canForage(P)) return false;
        } catch (e) {}
        return canBase.apply(this, arguments);
      };
    }
    if (typeof useBase === 'function') {
      window.RULES.use = function (P, perm, a) {
        const args = Array.prototype.slice.call(arguments);
        try {
          if (a && /forage/i.test(String(a.cost || '')) && !G._wowForageBypass) {
            if (!canForage(P)) return false;
            let pre = false;
            try { pre = canBase.call(window.RULES, P, perm, a); } catch (e) { pre = false; }
            if (!pre) return useBase.apply(this, arguments);
            if (canAskSelect(P) && !G._wowForagePick && !G._wowForageFood) {
              openForageSelect(P, ok => {
                if (!ok) return;
                G._wowForageBypass = true;
                try {
                  doForage(P);
                  useBase.apply(window.RULES, args);
                } finally { G._wowForageBypass = false; }
                refresh();
              });
              return true;
            }
            G._wowForageBypass = true;
            let r;
            try {
              doForage(P);
              r = useBase.apply(this, arguments);
            } finally { G._wowForageBypass = false; }
            return r;
          }
        } catch (e) { G._wowForageBypass = false; }
        return useBase.apply(this, arguments);
      };
    }
    window.RULES.__wowHooked = true;
  }
  try { hookRulesUse(); } catch (e) {}
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    try { window.addEventListener('load', hookRulesUse); } catch (e) {}
  }

  /* daño de combate: Atemsis */
  if (typeof combatDamageTriggers === 'function') {
    const cdtBase = combatDamageTriggers;
    combatDamageTriggers = function (P, attackers, connected) {
      const r = cdtBase.apply(this, arguments);
      try {
        if (P && connected && connected.size) {
          (attackers || []).forEach(a => {
            if (!a || !a.card || !connected.has(a.id)) return;
            const o = txtOf(a.card);
            if (/whenever .*deals damage to an opponent/i.test(o) && /reveal your hand/i.test(o)
                && /at least six different mana values/i.test(o)) {
              atemsisTrigger(P, nameOf(a));
            }
          });
        }
      } catch (e) {}
      return r;
    };
  }

  /* render: sincronizar tipos de cambiante */
  if (typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      try { syncAll(); } catch (e) {}
      return rbBase.apply(this, arguments);
    };
  }

  /* fin de turno: tipos perdidos y prisa de valiant se limpian solos */
  function cleanupWow() {
    try {
      [G && G.you, G && G.ai].forEach(P => {
        if (!P) return;
        (P.bf || []).forEach(x => {
          if (x && x._wowNoTypes) { x._wowNoTypes = false; syncPerm(x); }
        });
      });
    } catch (e) {}
  }
  ['endTurn', 'finishAiTurn', 'advanceTurn'].forEach(fn => {
    try {
      if (typeof window !== 'undefined' && typeof window[fn] === 'function') {
        const base = window[fn];
        window[fn] = function () { cleanupWow(); return base.apply(this, arguments); };
      }
    } catch (e) {}
  });

  /* ---------- API para el banco de pruebas ---------- */
  if (typeof window !== 'undefined') {
  /* «draw three cards, then put two cards from your hand on top of your library»
     (Cavalier of Gales, Brainstorm…): el motor robaba y no devolvía ninguna.
     Aproximación: se elige sola, primero las tierras que sobran y luego lo más caro. */
  const PUT_BACK = /draws? [a-z0-9]+ cards?, then puts? (a|one|two|three|\d+) cards? from (?:your|their) hand on (?:the )?top of (?:your|their) library/i;
  const applyBeforePutBack = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    const m = P && card ? PUT_BACK.exec(String(card.oracle || '')) : null;
    const libBefore = m ? (P.lib || []).length : 0;
    const r = applyBeforePutBack.apply(this, arguments);
    if (m && (P.lib || []).length < libBefore) {
      const lands = (P.hand || []).filter(n => { const c = cardOfN(n); return c && c.land; }).length;
      let spare = Math.max(0, lands - 2);
      for (let i = 0; i < numOf(m[1]) && P.hand.length; i++) {
        let at = -1;
        if (spare > 0) { at = P.hand.findIndex(n => { const c = cardOfN(n); return c && c.land; }); spare--; }
        if (at < 0) {
          let best = -1;
          P.hand.forEach((n, j) => {
            const c = cardOfN(n) || {};
            const v = c.land ? -1 : Number(c.cmc || 0);
            if (v > best || at < 0) { best = v; at = j; }
          });
        }
        P.lib.unshift(P.hand.splice(at, 1)[0]);
      }
      paint();
    }
    return r;
  };

  /* Cuatro disparos de Core Set 2020 que el motor resolvía mal. Se resuelven
     aquí enteros y su frase se quita del texto que sigue hacia el motor. */
  const BOUNCE_OTHER = /return another creature you control to its owner[’']s hand\.?/i;
  const TOP5_LAND = /reveal the top five cards of your library\. put a land card from among them onto the battlefield and the rest into your graveyard\.?/i;
  const LOOT_ANY = /discard any number of cards, then draw that many cards\.?/i;
  const WAVE = /deals (\d+) damage to target player and each creature that player controls/i;
  const applyBeforeM20 = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    const o = String((card && card.oracle) || '');
    if (P && BOUNCE_OTHER.test(o)) {
      /* «another»: la última copia en el campo es la que acaba de entrar */
      let self = null;
      (P.bf || []).forEach(x => { if (x.card && x.card.name === card.name) self = x; });
      const x = (P.bf || []).filter(y => y !== self && isCrea(y))
        .sort((a, b) => (a.token ? -1 : valX(a)) - (b.token ? -1 : valX(b)))[0];
      if (x) {
        P.bf = P.bf.filter(y => y !== x);
        if (!x.token) P.hand.push(x.name);
        paint();
      }
      return true;
    }
    /* el disparo de entrada llega partido por frases: se mira la carta entera */
    const full = String(((card && cardOfN(card.name)) || {}).oracle || '');
    if (P && TOP5_LAND.test(full) && /reveal the top five cards of your library/i.test(o)) {
      const top = (P.lib || []).splice(0, 5);
      const at = top.findIndex(n => { const c = cardOfN(n); return c && c.land; });
      if (at >= 0) {
        const land = instantiate(top.splice(at, 1)[0], false, P.deck);
        land.summoning = false;
        P.bf.push(land);
      }
      top.forEach(n => P.gy.push(n));
      paint();
      return true;
    }
    if (P && LOOT_ANY.test(o)) {
      /* se tiran las tierras que sobran (con 2 en la mano, o ninguna si ya hay 6) */
      let keep = (P.bf || []).filter(x => x.card && x.card.land).length >= 6 ? 0 : 2;
      let n = 0;
      P.hand = (P.hand || []).filter(nm => {
        const c = cardOfN(nm);
        if (!c || !c.land) return true;
        if (keep > 0) { keep--; return true; }
        P.gy.push(nm); n++;
        return false;
      });
      drawCards(P, n);
      paint();
      return true;
    }
    const w = P ? WAVE.exec(o) : null;
    const foe = P === G.you ? G.ai : G.you;
    const hit = w && foe ? (foe.bf || []).filter(isCrea) : [];
    const r = applyBeforeM20.apply(this, arguments);
    if (hit.length) {
      hit.forEach(x => { if (foe.bf.indexOf(x) >= 0) x.dmg = (x.dmg || 0) + Number(w[1]); });
      try { checkDeaths(); } catch (e) {}
      paint();
    }
    return r;
  };

    window.WOW = {
      version: VERSION,
      hasChangeling, grantsAllTypes, syncPerm, syncAll, markNoCreatureTypes, makeChangelingToken,
      namelessInversion, omniCopy, ALL_TYPES,
      adamantInfo, adamantMet, adamantEligible, stripAdamant, simulateSpend, rewriteAdamant,
      forageInfo, foodOf, canForage, doForage, applyForageReward, fireForageTriggers,
      valiantInfo, applyValiantEffect, triggerValiant, valiantTargetsFor,
      playerLostLife, revealTheirHandChooseNonland, revealHandEffect, thoughtStalkerEffect,
      distinctManaValues, atemsisTrigger,
      conspireInfo, conspirePool, openForageSelect, copyOmniFrom,
      canAskSelect,
      applySpell, playFromHand, applyTrigger, payMana: (typeof payMana === 'function' ? payMana : null),
      cardColors, addKwTemp, addPump
    };
  }
})();
