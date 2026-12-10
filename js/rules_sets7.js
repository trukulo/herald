/* ============================================================
   rules-sets 7 · mazmorras: venture e iniciativa (AFR)
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-sets 6`.

   - «Venture into the dungeon» mete al jugador en una mazmorra
     (si no está en ninguna) o lo mueve a una sala siguiente.
     Al entrar, la sala resuelve su efecto.
   - «You take the initiative» da la iniciativa y hace venturar.
     Con la iniciativa, al empezar tu mantenimiento, venturas.
   - Al terminar la última sala la mazmorra se cierra y el jugador
     queda fuera, listo para empezar otra.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Las salas que piden elegir (Tomb of Annihilation) eligen por
       ti: descartas la última carta y sacrificas lo más barato.
     - «Exile the top two and you may play them» (Mad Mage) usa la
       capa 9: van al destierro y se pueden jugar este turno.
     - La iniciativa no cambia de manos al recibir daño de combate.
     - La IA elige siempre Lost Mine of Phandelver.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 7';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const refresh = () => { try { renderBoard(); } catch (e) {} };
  const foeOf = P => (P === G.you ? G.ai : G.you);
  const txtOf = c => String((c && (c.oracle || c.en || c.text)) || '');

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs7.enter': '{p} entra en la mazmorra: {d}.',
        'rs7.room': '{d} · {r}: {t}',
        'rs7.pick': 'Elige mazmorra',
        'rs7.pickSub': 'La mazmorra no se puede cambiar hasta terminarla.',
        'rs7.next': 'Elige la siguiente sala de {d}.',
        'rs7.done': '{d} terminada: sales de la mazmorra.',
        'rs7.init': '{p} toma la iniciativa.',
        'rs7.initVenture': '{p} tiene la iniciativa y ventura.',
        'rs7.scry': 'Mirar {n}.',
        'rs7.token': 'Crea {n} ficha(s) {t}.',
        'rs7.treasure': 'Crea un Tesoro.',
        'rs7.counter': 'Un contador +1/+1 en {c}.',
        'rs7.drain': 'El rival pierde {n} vida y tú ganas {n}.',
        'rs7.pump': '{c} tiene {n}/0 hasta tu próximo turno.',
        'rs7.draw': 'Robas {n}.',
        'rs7.lose': 'Cada jugador pierde {n} vida.',
        'rs7.discard': '{p} descarta {c}.',
        'rs7.sac': '{p} sacrifica {c}.',
        'rs7.play': '{p} pone {n} carta(s) en la mano.',
        'rs7.noAtk': '{c} no puede atacar hasta tu próximo turno.',
        'rs7.meta': 'Mazmorra: {d} · {r}',
        'rs7.metaInit': ' · Iniciativa',
        'rs7.you': 'Tú',
        'rs7.ai': 'El rival',
        'rs7.gain': 'Ganas {n} vida.'
      });
      Object.assign(I18N.en, {
        'rs7.enter': '{p} enters the dungeon: {d}.',
        'rs7.room': '{d} · {r}: {t}',
        'rs7.pick': 'Choose a dungeon',
        'rs7.pickSub': 'You stay in a dungeon until you finish it.',
        'rs7.next': 'Choose the next room of {d}.',
        'rs7.done': '{d} is complete: you leave the dungeon.',
        'rs7.init': '{p} takes the initiative.',
        'rs7.initVenture': '{p} has the initiative and ventures.',
        'rs7.scry': 'Scry {n}.',
        'rs7.token': 'Create {n} {t} token(s).',
        'rs7.treasure': 'Create a Treasure.',
        'rs7.counter': 'A +1/+1 counter on {c}.',
        'rs7.drain': 'The opponent loses {n} life and you gain {n}.',
        'rs7.pump': '{c} gets {n}/0 until your next turn.',
        'rs7.draw': 'Draw {n}.',
        'rs7.lose': 'Each player loses {n} life.',
        'rs7.discard': '{p} discards {c}.',
        'rs7.sac': '{p} sacrifices {c}.',
        'rs7.play': '{p} puts {n} card(s) into hand.',
        'rs7.noAtk': '{c} cannot attack until your next turn.',
        'rs7.meta': 'Dungeon: {d} · {r}',
        'rs7.metaInit': ' · Initiative',
        'rs7.you': 'You',
        'rs7.ai': 'The opponent',
        'rs7.gain': 'You gain {n} life.'
      });
      Object.assign(I18N.fr, {
        'rs7.enter': '{p} entre dans le donjon : {d}.',
        'rs7.room': '{d} · {r} : {t}',
        'rs7.pick': 'Choisir un donjon',
        'rs7.pickSub': 'On reste dans un donjon jusqu’à la fin.',
        'rs7.next': 'Choisissez la salle suivante de {d}.',
        'rs7.done': '{d} terminé : vous sortez du donjon.',
        'rs7.init': '{p} prend l’initiative.',
        'rs7.initVenture': '{p} a l’initiative et explore.',
        'rs7.scry': 'Regard {n}.',
        'rs7.token': 'Crée {n} jeton(s) {t}.',
        'rs7.treasure': 'Crée un trésor.',
        'rs7.counter': 'Un marqueur +1/+1 sur {c}.',
        'rs7.drain': 'L’adversaire perd {n} points de vie et vous en gagnez {n}.',
        'rs7.pump': '{c} gagne {n}/0 jusqu’à votre prochain tour.',
        'rs7.draw': 'Vous piochez {n}.',
        'rs7.lose': 'Chaque joueur perd {n} points de vie.',
        'rs7.discard': '{p} défausse {c}.',
        'rs7.sac': '{p} sacrifie {c}.',
        'rs7.play': '{p} met {n} carte(s) en main.',
        'rs7.noAtk': '{c} ne peut pas attaquer jusqu’à votre prochain tour.',
        'rs7.meta': 'Donjon : {d} · {r}',
        'rs7.metaInit': ' · Initiative',
        'rs7.you': 'Vous',
        'rs7.ai': 'L’adversaire',
        'rs7.gain': 'Vous gagnez {n} points de vie.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · DATOS DE LAS MAZMORRAS (AFR)
     ============================================================ */
  const DUNGEONS = {
    phandelver: {
      name: 'Lost Mine of Phandelver',
      start: 'Cave Entrance',
      rooms: {
        'Cave Entrance': { fx: [['scry', 1]], next: ['Goblin Lair', 'Mine Tunnels'], text: 'Scry 1' },
        'Goblin Lair': { fx: [['token', 'Goblin', 1, 1, 'R']], next: ['Storeroom', 'Dark Pool'], text: 'a 1/1 red Goblin' },
        'Mine Tunnels': { fx: [['treasure']], next: ['Dark Pool', 'Fungi Cavern'], text: 'a Treasure' },
        'Storeroom': { fx: [['counter']], next: ['Temple of Dumathoin'], text: 'a +1/+1 counter' },
        'Dark Pool': { fx: [['drain', 1]], next: ['Temple of Dumathoin'], text: 'lose 1 life, you gain 1' },
        'Fungi Cavern': { fx: [['pump', -4, 0]], next: ['Temple of Dumathoin'], text: '-4/-0 until your next turn' },
        'Temple of Dumathoin': { fx: [['draw', 1]], next: [], text: 'draw a card' }
      }
    },
    tomb: {
      name: 'Tomb of Annihilation',
      start: 'Trapped Entry',
      rooms: {
        'Trapped Entry': { fx: [['lose', 1]], next: ['Veils of Fear', 'Oubliette'], text: 'each player loses 1 life' },
        'Veils of Fear': { fx: [['discardOrLose', 2]], next: ['Sandfall Cell'], text: 'lose 2 life unless they discard' },
        'Sandfall Cell': { fx: [['sacOrLose', 2]], next: ['Cradle of the Death God'], text: 'lose 2 life unless they sacrifice' },
        'Oubliette': { fx: [['discardSac']], next: ['Cradle of the Death God'], text: 'discard a card, sacrifice a creature, an artifact and a land' },
        'Cradle of the Death God': { fx: [['atropal']], next: [], text: 'create The Atropal' }
      }
    },
    madmage: {
      name: 'Dungeon of the Mad Mage',
      start: 'Yawning Portal',
      rooms: {
        'Yawning Portal': { fx: [['gain', 1]], next: ['Dungeon Level'], text: 'gain 1 life' },
        'Dungeon Level': { fx: [['scry', 1]], next: ['Goblin Bazaar', 'Twisted Caverns'], text: 'Scry 1' },
        'Goblin Bazaar': { fx: [['treasure']], next: ['Lost Level'], text: 'a Treasure' },
        'Twisted Caverns': { fx: [['cantAttack']], next: ['Lost Level'], text: 'a creature cannot attack' },
        'Lost Level': { fx: [['scry', 2]], next: ['Runestone Caverns', "Muiral's Graveyard"], text: 'Scry 2' },
        'Runestone Caverns': { fx: [['exilePlay', 2]], next: ['Deep Mines'], text: 'exile two, you may play them' },
        "Muiral's Graveyard": { fx: [['token', 'Skeleton', 1, 1, 'B', 2]], next: ['Deep Mines'], text: 'two 1/1 black Skeletons' },
        'Deep Mines': { fx: [['scry', 3]], next: ["Mad Wizard's Lair"], text: 'Scry 3' },
        "Mad Wizard's Lair": { fx: [['draw', 3]], next: [], text: 'draw three' }
      }
    }
  };

  const dungeonCopy = () => JSON.parse(JSON.stringify(DUNGEONS));

  /* ============================================================
     2 · EFECTOS DE SALA
     ============================================================ */
  const scryOf = (P, n) => {
    try {
      if (window.RULES && typeof window.RULES.applyScry === 'function') {
        window.RULES.applyScry(P, 'scry', n, 'dungeon', P !== G.you);
        return true;
      }
    } catch (e) {}
    return false;
  };

  const token = (P, name, p, t, color, many) => {
    const n = many || 1;
    for (let i = 0; i < n; i++) {
      try {
        spawnToken(P, { name, creature: true, cols: [color || 'C'], pt: { p: p || 1, t: t || 1 }, kw: [] });
      } catch (e) {}
    }
    return n;
  };

  const powerOf = x => { try { return typeof pwOf === 'function' ? pwOf(x) : (x.pow || 0); } catch (e) { return x.pow || 0; } };
  const bestCrea = P => (P.bf || []).filter(x => x && x.card && x.card.creature)
    .sort((a, b) => powerOf(b) - powerOf(a))[0] || null;

  function runFx(P, fx) {
    const kind = fx[0];
    const foe = foeOf(P);
    if (kind === 'scry') { scryOf(P, fx[1]); return T('rs7.scry', { n: fx[1] }); }
    if (kind === 'gain') { P.life += fx[1]; return T('rs7.gain', { n: fx[1] }); }
    if (kind === 'draw') { try { draw(P, fx[1]); } catch (e) {} return T('rs7.draw', { n: fx[1] }); }
    if (kind === 'token') {
      const n = token(P, fx[1], fx[2], fx[3], fx[4], fx[5]);
      return T('rs7.token', { n, t: fx[1] });
    }
    if (kind === 'treasure') {
      try { spawnToken(P, { name: 'Treasure', creature: false, cols: [], pt: null, kw: [] }); } catch (e) {}
      return T('rs7.treasure');
    }
    if (kind === 'counter') {
      const c = bestCrea(P);
      if (c) { c.ctr = (c.ctr || 0) + 1; return T('rs7.counter', { c: c.card.name }); }
      return '';
    }
    if (kind === 'drain') {
      foe.life -= fx[1]; P.life += fx[1];
      return T('rs7.drain', { n: fx[1] });
    }
    if (kind === 'pump') {
      const c = bestCrea(foe) || bestCrea(P);
      if (c) {
        c.a = (c.a || 0) + fx[1];
        c._rs7pumpBack = (c._rs7pumpBack || 0) - fx[1];
        c._rs7pumpOwner = P;
        return T('rs7.pump', { c: c.card.name, n: fx[1] });
      }
      return '';
    }
    if (kind === 'lose') {
      [G.you, G.ai].forEach(x => { if (x) x.life -= fx[1]; });
      return T('rs7.lose', { n: fx[1] });
    }
    if (kind === 'discardOrLose' || kind === 'discardSac') {
      const out = [];
      [P, foe].forEach(x => {
        if (!x) return;
        if (kind === 'discardOrLose') {
          if ((x.hand || []).length) {
            const nm = x.hand.pop();
            (x.gy = x.gy || []).push(nm);
            out.push(T('rs7.discard', { p: x === G.you ? T('rs7.you') : T('rs7.ai'), c: nm }));
          } else {
            x.life -= fx[1] || 2;
            out.push(T('rs7.lose', { n: fx[1] || 2 }));
          }
          return;
        }
        /* Oubliette: descarta una carta y sacrifica criatura, artefacto y tierra */
        if ((x.hand || []).length) {
          const nm = x.hand.pop();
          (x.gy = x.gy || []).push(nm);
          out.push(T('rs7.discard', { p: x === G.you ? T('rs7.you') : T('rs7.ai'), c: nm }));
        }
        ['creature', 'artifact', 'land'].forEach(kind2 => {
          const list = (x.bf || []).filter(y => {
            const ty = String((y.card && y.card.type) || '');
            if (kind2 === 'creature') return y.card && y.card.creature;
            if (kind2 === 'artifact') return /\bartifact\b/i.test(ty);
            return y.card && y.card.land;
          });
          const worst = list[list.length - 1];
          if (!worst) return;
          const i = x.bf.indexOf(worst);
          if (i >= 0) x.bf.splice(i, 1);
          (x.gy = x.gy || []).push(worst.card.name);
          out.push(T('rs7.sac', { p: x === G.you ? T('rs7.you') : T('rs7.ai'), c: worst.card.name }));
        });
      });
      return out.join(' ');
    }
    if (kind === 'sacOrLose') {
      const out = [];
      [P, foe].forEach(x => {
        if (!x) return;
        const c = bestCrea(x);
        if (!c) { x.life -= fx[1]; out.push(T('rs7.lose', { n: fx[1] })); return; }
        const i = x.bf.indexOf(c);
        if (i >= 0) x.bf.splice(i, 1);
        (x.gy = x.gy || []).push(c.card.name);
        out.push(T('rs7.sac', { p: x === G.you ? T('rs7.you') : T('rs7.ai'), c: c.card.name }));
      });
      return out.join(' ');
    }
    if (kind === 'atropal') {
      try {
        spawnToken(P, { name: 'The Atropal', creature: true, cols: ['B'], pt: { p: 4, t: 4 }, kw: ['deathtouch'] });
      } catch (e) {}
      return T('rs7.token', { n: 1, t: 'The Atropal' });
    }
    if (kind === 'cantAttack') {
      const c = bestCrea(foe) || bestCrea(P);
      if (c) {
        c._noAtkTurn = (G.turnNo || 0) + 1;
        return T('rs7.noAtk', { c: c.card.name });
      }
      return '';
    }
    if (kind === 'exilePlay') {
      /* con la capa 9, las cartas van al destierro y se pueden jugar este turno */
      const imp = window.RULES_SETS9;
      if (imp && typeof imp.exileTop === 'function') {
        const got = imp.exileTop(P, fx[1], false);
        return T('rs9.exile', {
          p: P === G.you ? T('rs9.you') : T('rs9.them'), n: got.length, when: T('rs9.thisTurn')
        });
      }
      const n = Math.min(fx[1], (P.lib || []).length);
      for (let i = 0; i < n; i++) P.hand.push(P.lib.shift());
      return T('rs7.play', { p: P === G.you ? T('rs7.you') : T('rs7.ai'), n });
    }
    return '';
  }

  /* ============================================================
     3 · VENTURE
     ============================================================ */
  const state = P => (P && P._dungeon) || null;

  function pickIndex(P, title, sub, items, cb) {
    if (P === G.you && window.RULES && typeof window.RULES.picker === 'function' && items.length > 1) {
      try {
        window.RULES.picker(title, sub, items, i => cb(i || 0));
        return;
      } catch (e) {}
    }
    cb(0);
  }

  function enterRoom(P, dId, room) {
    const st = state(P);
    if (!st) return false;
    const dun = DUNGEONS[dId];
    const r = dun && dun.rooms[room];
    if (!r) return false;
    st.room = room;
    const said = (r.fx || []).map(fx => { try { return runFx(P, fx); } catch (e) { return ''; } })
      .filter(Boolean).join(' ');
    log(T('rs7.room', { d: dun.name, r: room, t: r.text }), who(P));
    if (said) log(said, who(P));
    refresh();
    return true;
  }

  function startDungeon(P) {
    const ids = Object.keys(DUNGEONS);
    const pick = i => {
      const id = ids[i] || ids[0];
      P._dungeon = { d: id, room: '' };
      const dun = DUNGEONS[id];
      log(T('rs7.enter', { p: P === G.you ? T('rs7.you') : T('rs7.ai'), d: dun.name }), who(P));
      enterRoom(P, id, dun.start);
    };
    if (P === G.you) {
      pickIndex(P, T('rs7.pick'), T('rs7.pickSub'),
        ids.map(id => ({ label: DUNGEONS[id].name, tip: DUNGEONS[id].name })), pick);
    } else {
      pick(0);
    }
  }

  function venture(P) {
    if (!P || !G || G.over) return false;
    const st = state(P);
    if (!st) { startDungeon(P); return true; }
    const dun = DUNGEONS[st.d];
    const room = dun && dun.rooms[st.room];
    if (!room) { startDungeon(P); return true; }
    if (!(room.next || []).length) {
      /* última sala: se termina la mazmorra */
      P._dungeon = null;
      log(T('rs7.done', { d: dun.name }), who(P));
      refresh();
      return true;
    }
    const nexts = room.next;
    const go = i => enterRoom(P, st.d, nexts[i] || nexts[0]);
    if (P === G.you) {
      pickIndex(P, T('rs7.next', { d: dun.name }), '',
        nexts.map(nm => ({ label: nm, tip: DUNGEONS[st.d].rooms[nm] ? DUNGEONS[st.d].rooms[nm].text : '' })), go);
    } else {
      go(0);
    }
    return true;
  }

  /* ============================================================
     4 · INICIATIVA
     ============================================================ */
  function takeInitiative(P) {
    if (!P || !G || G.over) return false;
    [G.you, G.ai].forEach(x => { if (x) x._initiative = false; });
    P._initiative = true;
    log(T('rs7.init', { p: P === G.you ? T('rs7.you') : T('rs7.ai') }), who(P));
    venture(P);
    return true;
  }
  const hasInitiative = P => !!(P && P._initiative);

  /* mantenimiento: si tienes la iniciativa, venturas */
  if (typeof upkeepTriggers === 'function') {
    const up7Base = upkeepTriggers;
    upkeepTriggers = function (P) {
      const r = up7Base.apply(this, arguments);
      try {
        if (P && P._initiative && !G.over) {
          log(T('rs7.initVenture', { p: P === G.you ? T('rs7.you') : T('rs7.ai') }), who(P));
          venture(P);
        }
        [G.you, G.ai].forEach(X => {
          ((X && X.bf) || []).forEach(x => {
            if (!x) return;
            if (x._noAtkTurn != null && (G.turnNo || 0) > x._noAtkTurn) delete x._noAtkTurn;
            if (x._rs7pumpBack && x._rs7pumpOwner === P) {
              x.a = (x.a || 0) + x._rs7pumpBack;
              delete x._rs7pumpBack; delete x._rs7pumpOwner;
            }
          });
        });
      } catch (e) {}
      return r;
    };
  }

  /* una criatura marcada no ataca (Twisted Caverns) */
  if (typeof resolveCombat === 'function') {
    const rc7Base = resolveCombat;
    resolveCombat = function (atkP, defP, attackers, blocks) {
      const list = Array.isArray(attackers) ? attackers : [];
      const can = list.filter(a => !(a && a._noAtkTurn != null && (G.turnNo || 0) <= a._noAtkTurn));
      if (can.length === list.length) return rc7Base.apply(this, arguments);
      list.forEach(a => { if (can.indexOf(a) < 0) a.tapped = false; });
      if (!can.length) { refresh(); return true; }
      return rc7Base.call(this, atkP, defP, can, blocks);
    };
  }

  /* ============================================================
     5 · ENGANCHE AL TEXTO DE LAS CARTAS
     ============================================================ */
  const stripReminders = s => String(s || '').replace(/\([^)]*\)/g, ' ');
  function ventureCount(card) {
    const o = stripReminders(txtOf(card));
    const m = o.match(/venture into the dungeon/gi);
    let n = m ? m.length : 0;
    /* «…venture into the dungeon twice»: una ventura más */
    if (n && /venture into the dungeon[^.]*\btwice\b/i.test(o)) n += 1;
    return n;
  }
  function takesInitiative(card) {
    return /\byou take the initiative\b/i.test(stripReminders(txtOf(card)));
  }

  if (typeof applySpell === 'function') {
    const as7Base = applySpell;
    applySpell = function (P, card) {
      const r = as7Base.apply(this, arguments);
      try {
        if (P && card) {
          if (takesInitiative(card)) takeInitiative(P);
          else {
            const n = ventureCount(card);
            for (let i = 0; i < n; i++) venture(P);
          }
        }
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     6 · INDICADOR EN LA MESA
     ============================================================ */
  function paintMeta() {
    if (typeof document === 'undefined' || !G.you) return;
    const put = (id, P) => {
      const box = document.getElementById(id);
      if (!box) return;
      const old = box.querySelector('.rs7-dungeon');
      const st = state(P);
      if (!st) { if (old) old.remove(); return; }
      const dun = DUNGEONS[st.d];
      const el = old || document.createElement('span');
      el.className = 'rs7-dungeon';
      el.textContent = '🗝 ' + T('rs7.meta', { d: dun ? dun.name : '', r: st.room }) +
        (hasInitiative(P) ? T('rs7.metaInit') : '');
      if (!old) box.appendChild(el);
    };
    put('jYouMeta', G.you);
    put('jAiMeta', G.ai);
  }

  if (typeof renderBoard === 'function') {
    const rb7Base = renderBoard;
    renderBoard = function () {
      const r = rb7Base.apply(this, arguments);
      try { paintMeta(); } catch (e) {}
      return r;
    };
  }

  window.RULES_SETS7 = {
    version: VERSION,
    DUNGEONS, dungeonCopy,
    venture, ventureCount, takesInitiative, takeInitiative, hasInitiative,
    enterRoom, startDungeon, state, runFx, paintMeta,
    resolveCombatWrapped: resolveCombat, upkeepWrapped: upkeepTriggers
  };
})();
