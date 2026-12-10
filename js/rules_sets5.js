/* ============================================================
   rules-sets 5 · batallas y sitios (MOM)
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-sets 4`.

   Una batalla entra al campo con contadores de defensa (el número
   `defense` de la carta) y un protector. Tu oponente puede
   atacarla: el daño de combate quita contadores de defensa. Al
   quitar el último, la batalla se exilia y su controlador pone en
   el campo la cara trasera transformada (el planeswalker del
   Sitio).

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - El protector es siempre el rival de quien la lanza.
     - Atacar una batalla no permite bloquear: el daño entra entero.
       (El motor no tiene ese paso para objetivos que no son
       jugador ni planeswalker.)
     - Si la carta no trae `defense` ni caras, la batalla vale 3 y
       al caer solo se exilia.
     - La IA no ataca batallas.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 5';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const refresh = () => { try { renderBoard(); } catch (e) {} };
  const typeOf = x => String((x && x.card && (x.card.type || x.card.type_line)) || '');

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs5.enter': 'Batalla {c}: entra con {n} contadores de defensa.',
        'rs5.hit': 'Batalla {c}: {n} de daño, quedan {d} contadores de defensa.',
        'rs5.defeat': 'Batalla {c} derrotada: se exilia y entra transformada.',
        'rs5.defeatExile': 'Batalla {c} derrotada: se exilia.',
        'rs5.attack': 'Atacar la batalla {c}',
        'rs5.attackFirst': 'Elige primero tus atacantes.',
        'rs5.def': 'defensa {n}'
      });
      Object.assign(I18N.en, {
        'rs5.enter': 'Battle {c}: it enters with {n} defense counters.',
        'rs5.hit': 'Battle {c}: {n} damage, {d} defense counters left.',
        'rs5.defeat': 'Battle {c} is defeated: it is exiled and enters transformed.',
        'rs5.defeatExile': 'Battle {c} is defeated: it is exiled.',
        'rs5.attack': 'Attack the battle {c}',
        'rs5.attackFirst': 'Choose your attackers first.',
        'rs5.def': 'defense {n}'
      });
      Object.assign(I18N.fr, {
        'rs5.enter': 'Bataille {c} : elle arrive avec {n} marqueurs de défense.',
        'rs5.hit': 'Bataille {c} : {n} blessures, {d} marqueurs de défense restants.',
        'rs5.defeat': 'Bataille {c} vaincue : elle est exilée et arrive transformée.',
        'rs5.defeatExile': 'Bataille {c} vaincue : elle est exilée.',
        'rs5.attack': 'Attaquer la bataille {c}',
        'rs5.attackFirst': 'Choisissez d’abord vos attaquants.',
        'rs5.def': 'défense {n}'
      });
    }
  } catch (e) {}

  function isBattle(card) {
    return /\bbattle\b/i.test(String((card && (card.type || card.type_line)) || ''));
  }
  function isSiege(card) {
    return /\bsiege\b/i.test(String((card && (card.type || card.type_line)) || ''));
  }
  function defenseOf(card) {
    const n = Number(card && card.defense);
    return n > 0 ? Math.floor(n) : 3;
  }

  function controllerOf(perm) {
    if (!perm) return null;
    if (G.you && (G.you.bf || []).indexOf(perm) >= 0) return G.you;
    if (G.ai && (G.ai.bf || []).indexOf(perm) >= 0) return G.ai;
    return null;
  }

  /* entra con contadores de defensa y protector */
  function battleEnter(P, perm) {
    if (!P || !perm || !perm.card || !isBattle(perm.card)) return 0;
    if (perm._defense != null) return 0;
    perm._defense = defenseOf(perm.card);
    perm._protector = (P === G.you ? G.ai : G.you);
    perm.card = Object.assign({}, perm.card, { creature: false, land: false });
    log(T('rs5.enter', { c: nameOf(perm), n: perm._defense }), who(P));
    return perm._defense;
  }

  /* la batalla cae: se exilia y su controlador pone la cara trasera */
  function defeatBattle(perm) {
    const P = controllerOf(perm);
    if (!P || !perm || !perm.card) return false;
    const i = (P.bf || []).indexOf(perm);
    if (i >= 0) P.bf.splice(i, 1);
    const faces = perm.card.faces || [];
    if (faces.length > 1) {
      const f = faces[1] || {};
      const type = f.type || '';
      const card = Object.assign({}, perm.card, {
        name: f.name || perm.card.name,
        type,
        oracle: f.oracle || '',
        en: f.oracle || '',
        mana: f.mana || '',
        pow: f.pow != null ? f.pow : 0,
        tou: f.tou != null ? f.tou : 0,
        loyalty: f.loyalty != null ? f.loyalty : null,
        creature: /\bcreature\b/i.test(type),
        land: /\bland\b/i.test(type),
        defense: null,
        faces
      });
      const np = {
        id: (G._rs5id = (G._rs5id || 200000) + 1),
        name: card.name, card, tapped: false, dmg: 0,
        summoning: card.creature, pow: card.pow || 0, tou: card.tou || 0,
        a: 0, b: 0, ctr: 0, mctr: 0, attached: null, _fromBattle: true
      };
      if (card.loyalty != null) np.loyalty = card.loyalty;
      (P.bf = P.bf || []).push(np);
      log(T('rs5.defeat', { c: nameOf(perm) }), who(P));
      try { if (typeof applyTrigger === 'function') applyTrigger(P, np, 'etb'); } catch (e) {}
      refresh();
      return true;
    }
    (P.exile = P.exile || []).push(perm.name || (perm.card && perm.card.name));
    log(T('rs5.defeatExile', { c: nameOf(perm) }), who(P));
    refresh();
    return true;
  }

  /* quita contadores de defensa */
  function damageBattle(perm, n) {
    if (!perm || perm._defense == null) return false;
    const d = Math.max(0, Number(n) || 0);
    if (!d) return false;
    perm._defense -= d;
    if (perm._defense > 0) {
      log(T('rs5.hit', { c: nameOf(perm), n: d, d: perm._defense }), 'sys');
      refresh();
      return true;
    }
    perm._defense = 0;
    log(T('rs5.hit', { c: nameOf(perm), n: d, d: 0 }), 'sys');
    return defeatBattle(perm);
  }

  /* el jugador elige con qué atacantes golpea una batalla */
  function attackBattle(perm) {
    if (!G || G.over || G.turn !== 'you' || G.phase !== 'combat' || !perm) return false;
    const ids = Array.from(G.selected || []);
    if (!ids.length) {
      try { toast(T('rs5.attackFirst')); } catch (e) {}
      return false;
    }
    const allOn = ids.every(id => {
      const a = (G.you.bf || []).find(x => x.id === id);
      return a && a._atkBattle === perm.id;
    });
    ids.forEach(id => {
      const a = (G.you.bf || []).find(x => x.id === id);
      if (a) a._atkBattle = allOn ? null : perm.id;
    });
    refresh();
    return true;
  }

  /* combate: los atacantes de una batalla van aparte del combate normal */
  if (typeof resolveCombat === 'function') {
    const rc5Base = resolveCombat;
    resolveCombat = function (atkP, defP, attackers, blocks) {
      const list = Array.isArray(attackers) ? attackers : [];
      const onBattle = list.filter(a => a && a._atkBattle);
      if (!onBattle.length) return rc5Base.apply(this, arguments);
      const rest = list.filter(a => !(a && a._atkBattle));
      onBattle.forEach(a => {
        if (!(typeof hasKw === 'function' && hasKw(a, 'vigilance'))) a.tapped = true;
        const b = ((defP && defP.bf) || []).find(x => x.id === a._atkBattle);
        a._atkBattle = null;
        if (!b) return;
        const d = (typeof pwOf === 'function') ? pwOf(a) : (a.pow || 0);
        if (!d) return;
        if (typeof hasKw === 'function' && hasKw(a, 'lifelink') && atkP) atkP.life += d;
        damageBattle(b, d);
      });
      try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
      if (!rest.length) return true;
      return rc5Base.call(this, atkP, defP, rest, blocks);
    };
  }

  /* ---------- interfaz: contador de defensa y botón de ataque ---------- */
  function badge(cls, text, title, onClick) {
    const b = document.createElement('button');
    b.className = cls; b.type = 'button'; b.textContent = text; b.title = title;
    b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); onClick(); };
    return b;
  }

  function paintBattles() {
    if (typeof document === 'undefined' || !G.you) return;
    const mark = (zoneId, mine) => {
      const zone = document.getElementById(zoneId);
      if (!zone) return;
      const owner = mine ? G.you : G.ai;
      zone.querySelectorAll('.bcard[data-perm]').forEach(el => {
        const perm = (owner.bf || []).find(x => x.id === +el.dataset.perm);
        let b = el.querySelector('.rs5-def');
        if (perm && perm._defense != null) {
          const canAttack = !mine && G.turn === 'you' && G.phase === 'combat' && !G.over;
          if (!b) {
            b = badge('rs5-def', '⚔ ' + perm._defense, T('rs5.def', { n: perm._defense }), () => attackBattle(perm));
            el.appendChild(b);
          }
          b.textContent = '⚔ ' + perm._defense;
          b.title = T('rs5.def', { n: perm._defense });
          b.disabled = !canAttack;
          b.style.opacity = canAttack ? '1' : '.6';
          el.classList.toggle('battle-target', !!(canAttack && (G.selected || []).size && Array.from(G.selected).every(id => {
            const a = (G.you.bf || []).find(x => x.id === id);
            return a && a._atkBattle === perm.id;
          })));
        } else if (b) b.remove();
      });
    };
    mark('jYouBf', true);
    mark('jAiBf', false);
  }

  if (typeof renderBoard === 'function') {
    const rb5Base = renderBoard;
    renderBoard = function () {
      const r = rb5Base.apply(this, arguments);
      try { paintBattles(); } catch (e) {}
      return r;
    };
  }

  /* entrada al campo: contadores de defensa */
  if (typeof applyTrigger === 'function') {
    const t5Base = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = t5Base.apply(this, arguments);
      try {
        if (kind === 'etb' && perm && isBattle(perm.card)) {
          battleEnter(P, perm);
          refresh();
        }
      } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_SETS5 = {
    version: VERSION,
    isBattle, isSiege, defenseOf, battleEnter, damageBattle, defeatBattle,
    attackBattle, controllerOf, paintBattles, resolveCombatWrapped: resolveCombat
  };
})();
