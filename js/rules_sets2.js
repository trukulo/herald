/* ============================================================
   rules-sets 2 · segunda tanda de mecánicas de sets modernos
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-sets`:

     1. Fichas de Rol (WOE): se crean anexadas a una criatura,
        con su bono y su palabra clave, y sustituyen a otro Rol
        del mismo jugador sobre esa criatura.
     2. Entradas que el motor no miraba: «whenever an enchantment
        you control enters» (constelación), «eerie» y «whenever
        an artifact you control enters».
     3. Regateo (bargain): si puedes, se sacrifica una ficha o un
        artefacto/encantamiento y las frases «if it was bargained»
        se aplican; si no puedes, se quitan.
     4. Habitaciones (DSK): la puerta delantera se resuelve al
        entrar y la trasera queda como habilidad activada; al
        abrirla, se dispara «whenever you fully unlock a Room».

   Aproximaciones conscientes (en PLAN-REGLAS.md):
     - Regateo elige solo: siempre regatea si hay algo que
       sacrificar.
     - Habitación: al lanzarla se elige la puerta delantera; la
       trasera se paga con su propia habilidad.
     - El Rol Maldito deja a la criatura en 1/1 solo si era
       mayor; no baja una criatura que ya era menor.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 2';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = x => String((x && x.card && (x.card.en || x.card.oracle || x.card.oracle_en)) || '');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const typeOf = x => low((x && x.card && (x.card.type || x.card.type_line)) || '');
  const isEnch = x => /\benchantment\b/.test(typeOf(x));
  const isArt = x => /\bartifact\b/.test(typeOf(x));
  const isCrea = x => (typeof isCreature === 'function' ? isCreature(x) : /\bcreature\b/.test(typeOf(x)));
  const otherSide = P => (P === G.you ? G.ai : G.you);

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs2.role': 'Ficha de Rol {k} anexada a {c}.',
        'rs2.roleSwap': 'El Rol anterior de {c} va al cementerio.',
        'rs2.bargain': 'Regateo: se sacrifica {c}.',
        'rs2.room': 'Se abre la puerta delantera de {c}.',
        'rs2.room2': 'Se abre la puerta trasera de {c}: la habitación queda abierta del todo.',
        'rs2.unlock': '{c} se abre del todo: se dispara «unlock a Room».'
      });
      Object.assign(I18N.en, {
        'rs2.role': '{k} Role token attached to {c}.',
        'rs2.roleSwap': 'The old Role on {c} goes to the graveyard.',
        'rs2.bargain': 'Bargain: {c} is sacrificed.',
        'rs2.room': 'The front door of {c} opens.',
        'rs2.room2': 'The back door of {c} opens: the Room is fully unlocked.',
        'rs2.unlock': '{c} is fully unlocked: the Room trigger fires.'
      });
      Object.assign(I18N.fr, {
        'rs2.role': 'Jeton de rôle {k} attaché à {c}.',
        'rs2.roleSwap': 'L’ancien rôle sur {c} va au cimetière.',
        'rs2.bargain': 'Marchandage : {c} est sacrifié.',
        'rs2.room': 'La porte avant de {c} s’ouvre.',
        'rs2.room2': 'La porte arrière de {c} s’ouvre : la pièce est entièrement ouverte.',
        'rs2.unlock': '{c} est entièrement ouverte : le déclencheur de pièce se résout.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · FICHAS DE ROL
     ============================================================ */
  const ROLES = {
    cursed: { p: 0, t: 0, kw: [], set: [1, 1], oracle: 'Enchanted creature is 1/1.' },
    monster: { p: 1, t: 1, kw: ['trample'], oracle: 'Enchanted creature gets +1/+1 and has trample.' },
    royal: { p: 1, t: 1, kw: ['ward'], oracle: 'Enchanted creature gets +1/+1 and has ward {1}.' },
    wicked: { p: 1, t: 1, kw: ['menace'], death: 'Each opponent loses 1 life.', oracle: 'Enchanted creature gets +1/+1 and has menace.' },
    'young hero': { p: 0, t: 0, kw: [], atk: 'if its toughness is 3 or less, put a +1/+1 counter on it', oracle: 'Whenever this creature attacks, if its toughness is 3 or less, put a +1/+1 counter on it.' },
    sorcerer: { p: 1, t: 1, kw: [], atk: 'scry 1', oracle: 'Enchanted creature gets +1/+1 and has "Whenever this creature attacks, scry 1."' }
  };

  function roleSpec(kind) {
    return ROLES[low(kind).trim()] || null;
  }

  /* «create a Monster Role token attached to target creature you control» */
  function roleClause(text) {
    const m = String(text || '').match(/creates? (a|an|one|two|three|\d+) ([A-Za-z' ]+?) Role token attached to ([^.;)]+)/i);
    if (!m) return null;
    const n = /^\d+$/.test(m[1]) ? +m[1] : ({ a: 1, an: 1, one: 1, two: 2, three: 3 }[low(m[1])] || 1);
    return { n, kind: m[2].trim(), target: m[3].trim(), raw: m[0] };
  }

  /* quita la frase del Rol y su recordatorio en paréntesis (el recordatorio
     repite «gets +1/+1» y el motor antiguo lo tomaría como un pump) */
  function cleanRoleText(text, rc) {
    let t = String(text || '');
    if (rc && rc.raw) t = t.replace(rc.raw, ' ');
    t = t.replace(/\([^()]*(?:Role|Enchanted creature)[^()]*\)/gi, ' ');
    return t.replace(/\s{2,}/g, ' ').trim();
  }

  function roleTarget(P, self, phrase) {
    const p = String(phrase || '').trim();
    if (/^(it|this creature|this permanent)$/i.test(p) || /^that\b/i.test(p)) {
      return self && isCrea(self) ? self : null;
    }
    const foe = otherSide(P);
    const foeOnly = /opponent|you don't control|you do not control/i.test(p);
    const ownOnly = /you control|you own/i.test(p);
    let pool = [];
    if (!foeOnly) pool = pool.concat(((P && P.bf) || []).filter(isCrea));
    if (!ownOnly) pool = pool.concat(((foe && foe.bf) || []).filter(isCrea));
    if (/another|other/i.test(p) && self) pool = pool.filter(x => x !== self);
    return pool[0] || null;
  }

  function roleOn(P, target) {
    return (((P && P.bf) || [])).filter(x => x && x._role && x.roleTo === target.id)[0] || null;
  }

  function createRole(P, self, kind, target) {
    const spec = roleSpec(kind);
    if (!spec || !target || !P) return null;
    const old = roleOn(P, target);
    if (old) {
      try {
        const i = P.bf.indexOf(old);
        if (i >= 0) P.bf.splice(i, 1);
        (P.gy = P.gy || []).push(old.card.name);
        log(T('rs2.roleSwap', { c: nameOf(target) }), who(P));
      } catch (e) {}
    }
    const id = (typeof gid === 'number') ? ++gid : (Date.now() + Math.random());
    const perm = {
      id, name: kind + ' Role', token: true, tapped: false, dmg: 0, summoning: false,
      pow: 0, tou: 0, a: 0, b: 0, ctr: 0, mctr: 0, attached: target.id,
      roleTo: target.id, _role: { kind: low(kind).trim(), spec },
      card: {
        name: kind + ' Role', type: 'Token Enchantment — Aura Role', oracle: spec.oracle,
        en: spec.oracle, creature: false, land: false, basic: false, colors: [], ci: [], prod: [],
        img: '', sm: '', cmc: 0, mana: '', pow: null, tou: null, rarity: 'common', kw: [], legendary: false, set: '', token: true
      }
    };
    P.bf.push(perm);
    log(T('rs2.role', { k: kind, c: nameOf(target) }), who(P));
    return perm;
  }

  /* El Rol se va con la criatura. */
  if (typeof killPermanent === 'function') {
    const killBase = killPermanent;
    killPermanent = function (P, perm) {
      const r = killBase.apply(this, arguments);
      try {
        if (P && P.bf) {
          const gone = P.bf.filter(x => x && x._role && x.roleTo === perm.id);
          gone.forEach(x => {
            try { (P.gy = P.gy || []).push(x.card.name); } catch (e) {}
            const death = x._role && x._role.spec && x._role.spec.death;
            if (death) { try { applySpell(P, { oracle: death }, '', true); } catch (e) {} }
          });
          for (let i = P.bf.length - 1; i >= 0; i--) {
            const x = P.bf[i];
            if (x && x._role && x.roleTo === perm.id) P.bf.splice(i, 1);
          }
        }
      } catch (e) {}
      return r;
    };
  }

  /* bono del Rol sobre la criatura anexada, sumado al bono que ya había */
  function roleBonus(roleList, x, kind, base) {
    let r = Number(base) || 0;
    (roleList || []).forEach(y => {
      const sp = (y && y._role && y._role.spec) || {};
      r += kind === 'p' ? (sp.p || 0) : (sp.t || 0);
      if (sp.set) {
        const total = ((x.pow || 0) + (x.ctr || 0) - (x.mctr || 0) + r);
        const want = sp.set[kind === 'p' ? 0 : 1];
        if (total > want) r -= total - want;
      }
    });
    return r;
  }
  if (typeof bonusOf === 'function') {
    const bonusBase = bonusOf;
    bonusOf = function (x, kind) {
      const base = bonusBase.apply(this, arguments) || 0;
      try {
        const P = (typeof ownerOf === 'function') ? ownerOf(x) : null;
        const roles = (((P && P.bf) || [])).filter(y => y && y._role && y.roleTo === (x && x.id));
        return roleBonus(roles, x, kind, base);
      } catch (e) { return base; }
    };
  }
  if (typeof grantedKw === 'function') {
    const kwBase = grantedKw;
    grantedKw = function (x, k) {
      if (kwBase.apply(this, arguments)) return true;
      try {
        const P = (typeof ownerOf === 'function') ? ownerOf(x) : null;
        return (((P && P.bf) || [])).some(y => y && y._role && y.roleTo === (x && x.id) &&
          ((y._role.spec && y._role.spec.kw) || []).indexOf(low(k)) >= 0);
      } catch (e) { return false; }
    };
  }

  /* «whenever this creature attacks» del Rol (Joven Héroe, Hechicero) */
  function roleAttack(P, perm) {
    if (!P || !perm || !P.bf) return;
    P.bf.filter(y => y && y._role && y.roleTo === perm.id).forEach(y => {
      const atk = y._role.spec && y._role.spec.atk;
      if (!atk) return;
      if (/toughness is 3 or less/i.test(atk)) {
        let tou = 0;
        try { tou = typeof thOf === 'function' ? thOf(perm) : (perm.tou || 0); } catch (e) { tou = perm.tou || 0; }
        if (tou > 3) return;
      }
      try { applySpell(P, { oracle: atk + '.' }, '', true); } catch (e) {}
    });
  }

  /* ============================================================
     2 · «ENTRA UN ENCANTAMIENTO / UN ARTEFACTO»
     ============================================================ */
  const triggerText = s => String(s || '')
    .replace(/^(?:eerie|constellation|landfall)\s*[—–-]\s*/i, '')
    .replace(/^(?:whenever|when|at the beginning of)[^,]*,\s*/i, '')
    .trim();

  function sentences(text) {
    return String(text || '').replace(/\n/g, ' ').split(/\.\s+/).map(s => s.trim()).filter(Boolean);
  }

  function enterTriggers(P, perm) {
    if (!P || !perm || !perm.card) return 0;
    const ench = isEnch(perm), art = isArt(perm);
    if (!ench && !art) return 0;
    let n = 0;
    ((P.bf) || []).forEach(y => {
      if (!y.card || y === perm) return;
      sentences(y.card.oracle).forEach(sRaw => {
        const s = sRaw.replace(/^(?:eerie|constellation)\s*[—–-]\s*/i, '');
        const isEnchTrig = /^whenever an enchantment(?: you control)? enters/i.test(s);
        const isArtTrig = /^whenever an artifact(?: you control)? enters/i.test(s);
        if ((ench && isEnchTrig) || (art && isArtTrig)) {
          try { applySpell(P, Object.assign({}, y.card, { oracle: triggerText(s) }), nameOf(y), true); n++; } catch (e) {}
        }
      });
    });
    return n;
  }

  /* «whenever you fully unlock a Room» */
  function roomUnlockTriggers(P, room) {
    let n = 0;
    ((P.bf) || []).forEach(y => {
      if (!y.card) return;
      sentences(y.card.oracle).forEach(sRaw => {
        const s = sRaw.replace(/^(?:eerie)\s*[—–-]\s*/i, '');
        if (/whenever you fully unlock a Room/i.test(s)) {
          try { applySpell(P, Object.assign({}, y.card, { oracle: triggerText(s) }), nameOf(y), true); n++; } catch (e) {}
        }
      });
    });
    if (n) log(T('rs2.unlock', { c: nameOf(room) }), who(P));
    return n;
  }

  if (typeof applyTrigger === 'function') {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = trigBase.apply(this, arguments);
      try {
        if (kind === 'etb' && perm && perm.card) enterTriggers(P, perm);
        if (kind === 'attack' && perm && perm.card) roleAttack(P, perm);
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     3 · REGATEO (BARGAIN)
     ============================================================ */
  function cleanBargainText(text, bargained) {
    let t = String(text || '');
    if (!/\bbargain/i.test(t) && !/was bargained/i.test(t)) return t;
    t = t.replace(/\bBargain\s*\([^)]*\)/gi, ' ');
    if (/was bargained/i.test(t)) {
      if (bargained) {
        t = t.replace(/\bif (?:it|this (?:spell|creature|permanent)) was bargained,\s*/gi, '');
        t = t.replace(/\bif (?:it|this (?:spell|creature|permanent)) was bargained and\s*/gi, '');
      } else {
        t = t.split(/(?<=[.!?])\s+/).filter(s => !/was bargained/i.test(s)).join(' ');
      }
    }
    return t.replace(/\s{2,}/g, ' ').trim();
  }

  /* regateo: se sacrifica una ficha o un artefacto/encantamiento de valor ≤ 1 (no se tira una carta buena por un bonus pequeño) */
  const cheap = x => x && x.card && (x.token || ((isArt(x) || isEnch(x)) && (Number(x.card.cmc) || 0) <= 1));
  function canBargain(P) {
    return (((P && P.bf) || [])).filter(cheap).length > 0;
  }
  function pickBargain(P) {
    const pool = (((P && P.bf) || [])).filter(cheap);
    pool.sort((a, b) => (a.token ? 0 : 1) - (b.token ? 0 : 1));
    return pool[0] || null;
  }

  /* ============================================================
     4 · HABITACIONES (ROOM)
     ============================================================ */
  function roomInfo(card) {
    if (!card) return null;
    const type = low(card.type || card.type_line);
    if (!/\broom\b/.test(type) || !Array.isArray(card.faces) || card.faces.length < 2) return null;
    const clean = s => String(s || '').replace(/^\s*when you (?:fully )?unlock (?:this door|a door),?\s*/i, '').trim();
    const f0 = card.faces[0] || {}, f1 = card.faces[1] || {};
    return {
      first: clean(f0.oracle), second: clean(f1.oracle),
      firstMana: f0.mana || card.mana || '', secondMana: f1.mana || ''
    };
  }

  /* ============================================================
     ENVOLTORIOS DEL MOTOR
     ============================================================ */
  if (typeof applySpell === 'function') {
    const aplBase = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      if (!P || !card) return aplBase.apply(this, arguments);
      let oracle = String(card.en || card.oracle || card.oracle_en || '');
      let changed = false;

      /* regateo */
      if (/\bbargain\b|was bargained/i.test(oracle)) {
        const next = cleanBargainText(oracle, !!P._bargained);
        if (next !== oracle) { oracle = next; changed = true; }
      }

      /* rol: se crea la ficha anexada y el texto deja de crear un artefacto genérico */
      const rc = roleClause(oracle);
      if (rc) {
        const self = arguments[4] || (P.bf || []).find(x => x.card && low(x.card.name) === low(card.name));
        for (let i = 0; i < Math.min(rc.n, 4); i++) {
          const tgt = roleTarget(P, self, rc.target);
          if (tgt) createRole(P, self, rc.kind, tgt);
        }
        oracle = cleanRoleText(oracle, rc);
        changed = true;
      }

      /* habitación: abrir la segunda puerta dispara «fully unlock a Room» */
      if (card._roomId) {
        const perm = (P.bf || []).find(x => x.id === card._roomId);
        const ri = perm && perm._roomInfo;
        if (perm && ri && perm._doors < 2 && ri.second && oracle.indexOf(ri.second) >= 0) {
          perm._doors = 2;
          log(T('rs2.room2', { c: nameOf(perm) }), who(P));
          try { roomUnlockTriggers(P, perm); } catch (e) {}
        }
      }

      const patch = { oracle };
      if (card.en != null) patch.en = oracle;                       /* las capas de abajo leen «en» primero */
      if (card.oracle_en != null) patch.oracle_en = oracle;
      return aplBase.call(this, P, changed ? Object.assign({}, card, patch) : card, srcName, quiet, arguments[4]);
    };
  }

  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      const nm = asCommander ? (P.cmd && P.cmd.name) : P.hand[idx];
      let c = null;
      try { c = nm ? cardOfSafe(nm) : null; } catch (e) { c = null; }
      const text = String((c && (c.en || c.oracle)) || '');

      /* regateo: se paga antes de lanzar; si no hay nada, se quitan las frases */
      let paid = false;
      if (c && !asCommander && /\bBargain\b/i.test(text) && canBargain(P)) {
        let payable = true;
        try { payable = typeof canPay !== 'function' || canPay(P, costOf(c), 0); } catch (e) { payable = true; }
        const victim = payable ? pickBargain(P) : null;
        const sacFn = typeof sacrifice === 'function' ? sacrifice : (window.RULES && window.RULES.sacrifice);
        if (victim && typeof sacFn === 'function') {
          try { paid = !!sacFn(P, victim); if (paid) { P._bargained = true; log(T('rs2.bargain', { c: nameOf(victim) }), who(P)); } } catch (e) { paid = false; }
        }
      }

      /* habitación: la puerta delantera pone el coste y el texto */
      let room = null;
      try { room = c ? roomInfo(c) : null; } catch (e) { room = null; }
      const hadMana = c ? c.mana : null;
      const fixedMana = !!(room && c && !c.mana && room.firstMana);
      if (fixedMana) c.mana = room.firstMana;

      let ok = false;
      try {
        ok = playBase.apply(this, arguments);
      } finally {
        if (paid) P._bargained = false;
        if (fixedMana) c.mana = hadMana;
      }

      if (ok && room) {
        try {
          const perm = (P.bf || []).slice().reverse().find(x => x.card && low(x.card.name) === low(c.name));
          if (perm) {
            perm._room = true; perm._doors = 1; perm._roomInfo = room;
            try { applySpell(P, Object.assign({}, perm.card, { oracle: room.first }), nameOf(perm), true, perm); } catch (e) {}
            const line = room.secondMana && room.second ? room.secondMana + ': ' + room.second : '';
            perm.card = Object.assign({}, perm.card, {
              oracle: (room.first || '') + '\n' + line,
              en: (room.first || '') + '\n' + line,
              _roomId: perm.id
            });
            log(T('rs2.room', { c: nameOf(perm) }), who(P));
            try { renderBoard(); } catch (e) {}
          }
        } catch (e) {}
      }
      return ok;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_SETS2 = {
    version: VERSION,
    roleSpec, roleClause, roleTarget, createRole, roleOn, roleBonus, cleanRoleText, ROLES,
    enterTriggers, roomUnlockTriggers, cleanBargainText, canBargain,
    roomInfo, triggerText, isEnch, isArt
  };
})();
