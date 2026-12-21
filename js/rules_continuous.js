/* ============================================================
   rules-continuous · efectos continuos (CR 613): tipo y control
   ------------------------------------------------------------
   Segunda mitad de la fase 4 de PLAN-REGLAS.md.

   1 · Tipos de tierra
       «Each land is a Swamp/Forest/… in addition to its other
       land types» (Urborg, Tomb of Yawgmoth; Yavimaya, Cradle
       of Growth), «Each land is every basic land type …»
       (Dryad of the Ilysian Grove) y «Lands you control are
       every basic land type …» (Prismatic Omen). Cada tipo
       básico extra añade una unidad de maná del color de esa
       tierra en `manaUnits` y el color en `landMana`.

   2 · Auras que cambian el tipo
       Imprisoned in the Moon (tierra incolora con {T}: Add {C}),
       One with the Stars (encantamiento), Song of the Dryads
       (tierra básica Forest), Minimus Containment (Treasure) y
       Sugar Coat (Food); además, el subtipo al que convierten
       Frogify, Deep Freeze, Kenrith's Transformation, Witness
       Protection… («is a … Frog creature», «… and is a Wall in
       addition to its other types») y el Vehicle que pasa a ser
       criatura con Aerial Modification / Siege Modification.

   3 · Auras que cambian el control
       «You control enchanted creature/permanent/land/…»
       (Confiscate, Control Magic, In Bolas's Clutches, Lay
       Claim, Enslave, Kitnap, Illusory Gains, Tractor Beam…).
       El huésped pasa al campo de quien controla el Aura; si el
       Aura sale o pierde el huésped, la criatura vuelve al campo
       de su dueño. Con dos Auras de control gana la última en
       entrar (id más alto; el id hace de marca de tiempo).

   Aproximaciones (van a PLAN-REGLAS.md):
   - El tipo de tierra se aplica al permanente (copia de su
     carta), no al nombre: no cambia `basic` en las consultas de
     «busca una tierra básica».
   - Un Aura de tipo se recalcula al pintar; si otra capa cambia
     la misma carta (p. ej. «loses all abilities»), gana la
     última en pintar.
   - El control continuo no mueve el cementerio ni el destierro
     de la carta al dueño al morir: muere en el campo de quien
     la controla.
   - «As long as enchanted permanent is a Vehicle, it's a
     creature» solo mira si el tipo impreso tiene Vehicle.
   ============================================================ */
(() => {
  if (typeof window === 'undefined' && typeof G === 'undefined') return;
  if (window.CONTINUOUS && window.CONTINUOUS.version) return;

  const VERSION = 'rules-continuous 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const BASIC = { plains: 'W', island: 'U', swamp: 'B', mountain: 'R', forest: 'G' };
  const TYPES = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  const ALL_BASIC = ['W', 'U', 'B', 'R', 'G'];

  const sides = () => [G && G.you, G && G.ai].filter(Boolean);
  const isLandPerm = x => !!(x && x.card && (x.card.land || /\bland\b/i.test(String(x.card.type || ''))));
  const isAuraCard = c => !!c && (/aura/i.test(String(c.type || '')) || /^\s*enchant /im.test(String(c.oracle || c.en || '')));
  const rawTextOf = c => String((c && (c.oracle || c.en || c.oracle_en || c.text)) || '');
  const textOf = c => low(rawTextOf(c));
  const attachIdOf = a => {
    if (!a) return null;
    const id = [a.attachTo, a.equipTo, a.attached].find(v => v != null);
    return id == null ? null : id;
  };
  const returnsToHand = txt => /\breturn\b[^.]*\bto\b[^.]*\bhand\b/.test(String(txt || '').toLowerCase());
  const moveAuraToHand = (owner, aura) => {
    if (!owner || !aura) return false;
    const name = aura.name || (aura.card && aura.card.name);
    if (!name || !Array.isArray(owner.gy) || !Array.isArray(owner.hand)) return false;
    const idx = owner.gy.lastIndexOf(name);
    if (idx < 0) return false;
    owner.gy.splice(idx, 1);
    owner.hand.push(name);
    return true;
  };
  const allPerms = () => {
    let out = [];
    sides().forEach(P => { if (P && Array.isArray(P.bf)) out = out.concat(P.bf); });
    return out.filter(x => x && x.card);
  };
  const sideOf = x => sides().filter(P => (P.bf || []).indexOf(x) >= 0)[0] || null;

  function attachedAuras(x) {
    if (!x || !x.card) return [];
    return allPerms().filter(a => {
      if (a === x || !a.card || !isAuraCard(a.card)) return false;
      const id = attachIdOf(a);
      return id != null && id === x.id;
    });
  }

  /* ---------- 1 · tipos básicos de tierra ---------- */
  const LAND_EFFECTS = new Map();
  function landEffectOf(card) {
    const t = textOf(card);
    const hit = LAND_EFFECTS.get(t);
    if (hit) return hit;
    const fx = { each: [], own: [] };
    let m;
    if (/each land is every basic land type in addition to its other (?:land )?types/.test(t)) fx.each = ALL_BASIC.slice();
    else if ((m = t.match(/each land is an? (plains|island|swamp|mountain|forest) in addition to its other/))) fx.each = [BASIC[m[1]]];
    if (/lands you control are every basic land type in addition to their other (?:land )?types/.test(t)) fx.own = ALL_BASIC.slice();
    else if ((m = t.match(/lands you control are each? (?:a )?(plains|island|swamp|mountain|forest) in addition to their other/))) fx.own = [BASIC[m[1]]];
    LAND_EFFECTS.set(t, fx);
    return fx;
  }

  function basicTypesOf(x) {
    const out = [];
    if (!isLandPerm(x)) return out;
    const me = sideOf(x);
    allPerms().forEach(src => {
      const fx = landEffectOf(src.card);
      const from = sideOf(src);
      let add = fx.each.slice();
      if (fx.own.length && me && from === me) add = add.concat(fx.own);
      add.forEach(c => { if (out.indexOf(c) < 0) out.push(c); });
    });
    return out;
  }

  function extraColors(x) {
    const out = [];
    if (!isLandPerm(x)) return out;
    basicTypesOf(x).forEach(c => { if (out.indexOf(c) < 0) out.push(c); });
    return out;
  }

  /* ---------- 2 · Auras que cambian el tipo ---------- */
  function cap(s) { const t = String(s || ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  const COLOR_WORDS = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
  function parseColors(str) {
    const out = [];
    const lowStr = String(str || '').toLowerCase();
    if (/colorless/i.test(lowStr)) return out;
    Object.keys(COLOR_WORDS).forEach(w => {
      if (new RegExp('\\b' + w + '\\b', 'i').test(lowStr)) { if (out.indexOf(COLOR_WORDS[w]) < 0) out.push(COLOR_WORDS[w]); }
    });
    return out;
  }
  function nameFromAura(card) {
    const raw = rawTextOf(card);
    const m = raw.match(/\bnamed\s+(.+?)(?:\.|\(|$)/i);
    if (!m) return null;
    const nm = m[1].trim();
    return nm || null;
  }

  function addSubtype(baseType, sub) {
    const t = String(baseType || '');
    const d = t.indexOf('\u2014');
    if (d >= 0) {
      const head = t.slice(0, d).trim();
      const subs = t.slice(d + 1).trim();
      if (low(subs).split(/\s+/).indexOf(low(sub)) >= 0) return t;
      return head + ' \u2014 ' + (subs ? subs + ' ' : '') + sub;
    }
    if (/\bCreature\b/i.test(t) || /\bVehicle\b/i.test(t) || /\bLand\b/i.test(t) || /\bArtifact\b/i.test(t) || /\bEnchantment\b/i.test(t)) return t.trim() + ' \u2014 ' + sub;
    return t;
  }

  function replaceSubtype(baseType, sub) {
    const m = String(baseType || '').match(/^(.*?\bCreature)\b/);
    return (m ? m[1].trim() : 'Creature') + ' \u2014 ' + sub;
  }

  function isTypeAura(card) {
    const t = textOf(card);
    if (!t) return false;
    return /enchanted permanent is a colorless land with/.test(t)
      || /enchanted permanent is a colorless (?:plains|island|swamp|mountain|forest) land/.test(t)
      || /enchanted permanent is an? (?:colorless )?(?:treasure|food) artifact with/.test(t)
      || /enchanted permanent is an enchantment and loses all other card types/.test(t)
      || /as long as enchanted permanent is a vehicle, it.?s a creature in addition to its other types/.test(t)
      || /in addition to its other (?:colors and )?types/.test(t)
      || /enchanted creature (?:loses all abilities and )?is an? [^.]* with base power and toughness/.test(t);
  }

  function typeAuraPatch(x) {
    const patch = {};
    let any = false;
    const base = x._typeBase || x.card;
    const baseType = String((base && base.type) || '');
    const merge = p => { Object.assign(patch, p); any = true; };
    attachedAuras(x).forEach(a => {
      const t = textOf(a.card);
      let m;
      if (!t) return;
      if (/enchanted permanent is a colorless land with \W*\{t\}: add \{c\}\W*/.test(t)) {
        merge({
          type: 'Land', land: true, basic: false, creature: false, artifact: false, enchantment: false,
          planeswalker: false, legendary: false, colors: [], ci: [], prod: ['C'], pow: 0, tou: 0,
          kw: [], oracle: '{T}: Add {C}.', en: '{T}: Add {C}.'
        });
        return;
      }
      m = t.match(/enchanted permanent is a colorless (plains|island|swamp|mountain|forest) land/);
      if (m) {
        const col = BASIC[m[1]];
        merge({
          type: 'Basic Land \u2014 ' + TYPES[col], land: true, basic: true, creature: false, artifact: false,
          enchantment: false, planeswalker: false, legendary: false, colors: [], ci: [col], prod: [col],
          pow: 0, tou: 0, kw: [], oracle: '{T}: Add {' + col + '}.', en: '{T}: Add {' + col + '}.'
        });
        return;
      }
      m = rawTextOf(a.card).match(/Enchanted permanent is an? (?:colorless )?(Treasure|Food) artifact with [\u0022\u201c]([^\u0022\u201d]+)[\u0022\u201d]/i);
      if (m) {
        const ab = m[2].replace(/[\u2018\u2019]/g, "'");
        merge({
          type: 'Artifact \u2014 ' + cap(m[1]), land: false, basic: false, creature: false, artifact: true,
          enchantment: false, planeswalker: false, legendary: false, colors: [], ci: [], prod: [],
          pow: 0, tou: 0, kw: [], oracle: ab, en: ab
        });
        return;
      }
      if (/enchanted permanent is an enchantment and loses all other card types/.test(t)) {
        merge({ type: 'Enchantment', land: false, basic: false, creature: false, artifact: false, planeswalker: false, pow: 0, tou: 0 });
        return;
      }
      if (/as long as enchanted permanent is a vehicle, it.?s a creature in addition to its other types/.test(t)) {
        if (/\bvehicle\b/i.test(baseType)) merge({ creature: true });
        return;
      }
      m = rawTextOf(a.card).toLowerCase().match(/enchanted creature (?:loses all abilities and )?is an? (.+?) (?:creature )?with base power and toughness/i);
      if (m) {
        const seg = m[1].trim();
        const words = seg.split(/\s+/);
        const sub = words[words.length - 1];
        const colorStr = words.slice(0, -1).join(' ');
        const patch = { type: replaceSubtype(baseType, cap(sub)), creature: true };
        if (/colorless/i.test(colorStr)) { patch.colors = []; patch.ci = []; }
        else { const cs = parseColors(colorStr); if (cs.length) { patch.colors = cs; patch.ci = cs.slice(); } }
        const nm = nameFromAura(a.card);
        if (nm) patch.name = nm;
        merge(patch);
        return;
      }
      m = rawTextOf(a.card).match(/is an? ([a-z]+) in addition to its other types/i);
      if (m) {
        const sub = m[1].trim();
        const patch = { type: addSubtype(baseType, cap(sub)), creature: true };
        merge(patch);
      }
      m = rawTextOf(a.card).match(/(?:is|becomes|it'?s) an? (?:\d+\/\d+\s+)?((?:[a-z]+\s+and\s+)*[a-z]+)\s+([a-z]+)(?:\s+creature|\s+in addition)/i);
      if (m) {
        const colorStr = m[1].trim();
        const sub = m[2].trim();
        const patch = { type: addSubtype(baseType, cap(sub)), creature: true };
        if (/colorless/i.test(colorStr)) { patch.colors = []; patch.ci = []; }
        else { const cs = parseColors(colorStr); if (cs.length) {
          const baseColors = (base && Array.isArray(base.colors)) ? base.colors.slice() : [];
          const merged = baseColors.slice();
          cs.forEach(c => { if (merged.indexOf(c) < 0) merged.push(c); });
          patch.colors = merged; patch.ci = merged.slice();
        } }
        const nm = nameFromAura(a.card);
        if (nm) patch.name = nm;
        merge(patch);
      }
    });
    return any ? patch : null;
  }

  function syncType(x) {
    if (!x || !x.card) return 0;
    const patch = typeAuraPatch(x);
    if (patch) {
      const src = x._typeBase || x.card;
      if (!x._typeBase) x._typeBase = src;
      const next = Object.assign({}, src, patch);
      const same = x._typeApplied && x._typeApplied === x.card
        && x._typeApplied.type === next.type && x._typeApplied.oracle === next.oracle
        && x._typeApplied.creature === next.creature && x._typeApplied.land === next.land;
      if (!same) {
        x.card = next;
        x._typeApplied = next;
        return 1;
      }
      return 0;
    }
    if (x._typeBase) {
      const cur = x.card;
      const applied = x._typeApplied;
      const restore = x._typeBase;
      x._typeBase = null;
      x._typeApplied = null;
      if (cur === applied) x.card = restore;
      return 1;
    }
    return 0;
  }

  /* ---------- 3 · Auras que cambian el control ---------- */
  function isControlAura(card) {
    const t = textOf(card);
    return /\byou control enchanted (?:creature|permanent|land|artifact|enchantment|planeswalker|nonlegendary creature)\b/.test(t);
  }

  function controlAuraOf(x) {
    if (!x || !x.card) return null;
    const list = attachedAuras(x).filter(a => isControlAura(a.card));
    if (!list.length) return null;
    return list.sort((a, b) => (b.id || 0) - (a.id || 0))[0];
  }

  function reconcileControl() {
    const S = sides();
    const items = [];
    S.forEach(side => {
      (side.bf || []).forEach(a => {
        if (!a || !a.card || !isControlAura(a.card)) return;
        const hid = attachIdOf(a);
        if (hid == null) return;
        const host = allPerms().filter(x => x !== a && x.id === hid)[0];
        if (host) items.push({ aura: a, host: host, side: side });
      });
    });
    const best = new Map();
    items.forEach(it => {
      const prev = best.get(it.host.id);
      if (!prev || (it.aura.id || 0) > (prev.aura.id || 0)) best.set(it.host.id, it);
    });
    let moves = 0;
    allPerms().slice().forEach(x => {
      const cur = sideOf(x);
      if (!cur) return;
      const win = best.get(x.id);
      if (win) {
        if (win.side === cur) { x._ctrlBy = win.aura; return; }
        const home = x._ctrlHome || cur;
        cur.bf = cur.bf.filter(y => y !== x);
        if ((win.side.bf || []).indexOf(x) < 0) win.side.bf.push(x);
        x._ctrlHome = home;
        x._ctrlBy = win.aura;
        moves++;
        return;
      }
      if (x._ctrlHome) {
        const home = x._ctrlHome;
        cur.bf = cur.bf.filter(y => y !== x);
        if (home && home.bf && home.bf.indexOf(x) < 0) home.bf.push(x);
        x._ctrlHome = null;
        x._ctrlBy = null;
        moves++;
      }
    });
    return moves;
  }

  /* ---------- ganchos del motor ---------- */
  function syncAll() {
    let n = 0;
    try { n += reconcileControl(); } catch (e) {}
    try { allPerms().forEach(x => { n += syncType(x); }); } catch (e) {}
    return n;
  }

  if (typeof manaUnits === 'function') {
    const muBase = manaUnits;
    manaUnits = function (x) {
      const units = muBase.apply(this, arguments) || [];
      try {
        const extra = extraColors(x);
        if (!extra.length) return units;
        const out = units.slice();
        const have = {};
        out.forEach(u => (Array.isArray(u) ? u : [u]).forEach(c => { have[c] = true; }));
        extra.forEach(c => { if (!have[c]) { out.push([c]); have[c] = true; } });
        return out;
      } catch (e) { return units; }
    };
  }

  if (typeof landMana === 'function') {
    const lmBase = landMana;
    landMana = function (x) {
      const base = lmBase.apply(this, arguments) || [];
      try {
        const extra = extraColors(x);
        if (!extra.length) return base;
        const out = base.slice();
        extra.forEach(c => { if (out.indexOf(c) < 0) out.push(c); });
        return out;
      } catch (e) { return base; }
    };
  }

  /* ---------- 5 · Aura que sale del campo (bounce, destierro, sacrificio) ---------- */
  function auraLeaves(side, x) {
    if (!x || x.id == null) return;
    try {
      const auras = allPerms().filter(a => a && a.card && isAuraCard(a.card) && attachIdOf(a) === x.id);
      auras.forEach(a => {
        const owner = sideOf(a) || side;
        const txt = String(a.card.oracle || a.card.en || a.card.oracle_en || '').toLowerCase();
        const parts = txt.split(/[.\n]/).filter(s =>
          /\b(leaves the battlefield|put into (?:a|your|its owner's|the) graveyard)\b/.test(s)
          && (/enchanted/.test(s) || /leaves the battlefield/.test(s) || /put into/.test(s))
        );
        const toHand = parts.some(returnsToHand);
        parts.forEach(s => { try { applySpell(owner, Object.assign({}, a.card, { oracle: s }), (typeof cardName === 'function' ? cardName(a.card) : (a.card.name || '')), true); } catch (e) {} });
        if (owner && Array.isArray(owner.bf)) {
          owner.bf = owner.bf.filter(y => y !== a);
          if (!a.token && !a._cmd && Array.isArray(owner.gy)) owner.gy.push(a.name || (a.card && a.card.name));
        }
        if (toHand) moveAuraToHand(owner, a);
      });
    } catch (e) {}
    try {
      if (x && x.card && isAuraCard(x.card)) {
        const owner = (typeof sideOf === 'function' ? sideOf(x) : null) || side;
        const txt = String(x.card.oracle || x.card.en || x.card.oracle_en || '').toLowerCase();
        const parts = txt.split(/[.\n]/).filter(s =>
          /\b(leaves the battlefield|put into (?:a|your|its owner's|the) graveyard)\b/.test(s)
        );
        const toHand = parts.some(returnsToHand);
        parts.forEach(s => { try { applySpell(owner, Object.assign({}, x.card, { oracle: s }), (typeof cardName === 'function' ? cardName(x.card) : (x.card.name || '')), true); } catch (e) {} });
        if (toHand) moveAuraToHand(owner, x);
      }
    } catch (e) {}
    try { if (typeof syncAll === 'function') syncAll(); } catch (e) {}
  }

  if (typeof renderBoard === 'function' && !renderBoard.__contWrap) {
    const rbBase = renderBoard;
    const wrapped = function () {
      try { syncAll(); } catch (e) {}
      return rbBase.apply(this, arguments);
    };
    wrapped.__contWrap = true;
    renderBoard = wrapped;
  }

  /* ---------- 4 · disparos al morir/irse un Aura ---------- */
  if (typeof diesTrigger === 'function' && !diesTrigger.__contWrap) {
    const dtBase = diesTrigger;
    const wrapped = function (P, x) {
      try { dtBase.apply(this, arguments); } catch (e) {}
      try {
        if (x && x.id != null) {
          const auras = allPerms().filter(a => a && a.card && isAuraCard(a.card) && attachIdOf(a) === x.id);
          auras.forEach(a => {
            const owner = sideOf(a) || P;
            const txt = String(a.card.oracle || a.card.en || a.card.oracle_en || '').toLowerCase();
            const parts = txt.split(/[.\n]/).filter(s =>
              /\b(dies|leaves the battlefield|put into (?:a|your|its owner's|the) graveyard)\b/.test(s)
              && (/enchanted/.test(s) || /leaves the battlefield/.test(s) || /put into/.test(s))
            );
            const toHand = parts.some(returnsToHand);
            parts.forEach(s => { try { applySpell(owner, Object.assign({}, a.card, { oracle: s }), (typeof cardName === 'function' ? cardName(a.card) : (a.card.name || '')), true); } catch (e) {} });
            if (owner && Array.isArray(owner.bf)) {
              owner.bf = owner.bf.filter(y => y !== a);
              if (!a.token && !a._cmd && Array.isArray(owner.gy)) owner.gy.push(a.name || (a.card && a.card.name));
            }
            if (toHand) moveAuraToHand(owner, a);
          });
        }
      } catch (e) {}
      try {
        if (x && x.card && isAuraCard(x.card)) {
          const owner = (typeof sideOf === 'function' ? sideOf(x) : null) || P;
          const txt = String(x.card.oracle || x.card.en || x.card.oracle_en || '').toLowerCase();
          const parts = txt.split(/[.\n]/).filter(s =>
            /\b(leaves the battlefield|put into (?:a|your|its owner's|the) graveyard)\b/.test(s)
          );
          const toHand = parts.some(returnsToHand);
          parts.forEach(s => { try { applySpell(owner, Object.assign({}, x.card, { oracle: s }), (typeof cardName === 'function' ? cardName(x.card) : (x.card.name || '')), true); } catch (e) {} });
          if (toHand) moveAuraToHand(owner, x);
        }
      } catch (e) {}
      try { if (typeof syncAll === 'function') syncAll(); } catch (e) {}
    };
    wrapped.__contWrap = true;
    diesTrigger = wrapped;
    if (typeof window !== 'undefined') window.diesTrigger = wrapped;
  }

  window.CONTINUOUS = {
    version: VERSION,
    basicTypesOf: basicTypesOf,
    landEffectOf: landEffectOf,
    isTypeAura: isTypeAura,
    typeAuraPatch: typeAuraPatch,
    syncType: syncType,
    isControlAura: isControlAura,
    controlAuraOf: controlAuraOf,
    reconcileControl: reconcileControl,
    syncAll: syncAll,
    auraLeaves: auraLeaves,
    manaUnits: function (x) { return typeof manaUnits === 'function' ? manaUnits(x) : []; },
    landMana: function (x) { return typeof landMana === 'function' ? landMana(x) : []; }
  };
})();
