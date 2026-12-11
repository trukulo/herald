/* ============================================================
   rules-counters · contadores con nombre propio
   ------------------------------------------------------------
   El motor guarda un solo número de contadores por permanente
   (`perm.ctr` para +1/+1 y `perm.mctr` para -1/-1). Las cartas de
   los 16 sets que llevan un contador con nombre («page», «wish»,
   «divinity», «fellowship», «revival», «task») no se podían leer
   por separado.

   Esta capa añade un almacén aparte, `perm.nctr`, con un número por
   nombre. No toca `ctr`/`mctr`: los +1/+1 y -1/-1 siguen igual y
   `addCtr` no cambia. Cubre las 7 cartas de los 16 sets:

     1. Tome of Legends (ELD): entra con un contador page. Al
        atacar con una o más criaturas, un contador page más.
        {1}, {T}, quitar un page: robar una carta.
     2. Wishclaw Talisman (ELD/FDN): entra con tres wish. {1}, {T},
        quitar un wish: busca una carta (la mejor de la biblioteca),
        a la mano, baraja, y un oponente gana el control.
     3. Myojin of Night's Reach (FDN): entra con un divinity.
        Indestructible mientras lo tenga. Quitar el divinity: cada
        oponente descarta su mano.
     4. Nine-Lives Familiar (FDN): entra con ocho revival. Al morir
        con un revival, vuelve al campo al final del turno con uno
        menos.
     5. Banner of Kinship (FDN): elige un tipo de criatura, entra
        con un fellowship por cada criatura tuya de ese tipo, y
        esas criaturas llevan +1/+1 por cada fellowship.
     6. Heliod's Punishment (THB): entra con cuatro task. La
        criatura encantada tiene «{T}: quitar un task; si no queda
        ninguno, destruir esta Aura». «No puede atacar ni bloquear»
        y «pierde las habilidades» ya los lee la capa de auras.
     7. Mazemind Tome (FDN): {T}, poner un page: adivinar 1.
        {2}, {T}, poner un page: robar. Con cuatro o más page, se
        exilia y ganas 4 vidas.

   Las habilidades se ofrecen con una insignia «◆» en la carta,
   igual que `rules_core` y `rules_more`. El jugador elige con el
   selector del motor (`window.RULES.picker`).

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - No hay comandante en Herald: Tome of Legends suma su page
       al atacar con cualquier criatura, una vez por combate.
     - Banner of Kinship elige el tipo más común entre tus
       criaturas; el motor no pregunta por una elección de tipo.
     - Wishclaw busca la mejor carta de la biblioteca (la de más
       valor de maná que no sea tierra); el motor no tiene
       buscador propio.
     - Nine-Lives Familiar entra siempre con sus revival, no solo
       si lo lanzaste desde la mano.
     - Myojin entra siempre con su divinity por la misma razón.
     - La habilidad del Aura de Heliod se ofrece en el Aura y
       gira a la criatura encantada.
     - La insignia y estas habilidades son del jugador; la IA no
       las usa.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-counters 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (G && P === G.you) ? 'you' : 'ai';
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const other = P => (P === G.you ? G.ai : G.you);
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const isCrea = x => !!x && (x.creature || /creature/i.test(String((x.card && x.card.type) || x.type || '')));

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'ctr.abil': 'Habilidades con contadores',
        'ctr.cost': '{c}: {a}',
        'ctr.need': 'No puedes activar {c}.',
        'ctr.page': '{c}: un contador page.',
        'ctr.wish': '{c}: buscas una carta y {p} gana el control de {c}.',
        'ctr.divinity': "{c}: cada oponente descarta su mano.",
        'ctr.task': '{c}: un contador task menos.',
        'ctr.mazeExile': '{c}: cuatro contadores page, se exilia y ganas 4 vidas.',
        'ctr.revival': '{c} vuelve al campo con {n} contadores revival.',
        'ctr.banner': '{c}: {n} contadores fellowship ({t}).'
      });
      Object.assign(I18N.en, {
        'ctr.abil': 'Counter abilities',
        'ctr.cost': '{c}: {a}',
        'ctr.need': 'You cannot activate {c}.',
        'ctr.page': '{c}: one page counter.',
        'ctr.wish': '{c}: you search a card and {p} gains control of {c}.',
        'ctr.divinity': '{c}: each opponent discards their hand.',
        'ctr.task': '{c}: one task counter less.',
        'ctr.mazeExile': '{c}: four page counters, it is exiled and you gain 4 life.',
        'ctr.revival': '{c} returns with {n} revival counters.',
        'ctr.banner': '{c}: {n} fellowship counters ({t}).'
      });
      Object.assign(I18N.fr, {
        'ctr.abil': 'Capacités à marqueurs',
        'ctr.cost': '{c} : {a}',
        'ctr.need': 'Vous ne pouvez pas activer {c}.',
        'ctr.page': '{c} : un marqueur page.',
        'ctr.wish': '{c} : vous cherchez une carte et {p} gagne le contrôle de {c}.',
        'ctr.divinity': '{c} : chaque adversaire défausse sa main.',
        'ctr.task': '{c} : un marqueur task de moins.',
        'ctr.mazeExile': '{c} : quatre marqueurs page, il est exilé et vous gagnez 4 vies.',
        'ctr.revival': '{c} revient avec {n} marqueurs revival.',
        'ctr.banner': '{c} : {n} marqueurs fellowship ({t}).'
      });
    }
  } catch (e) {}

  /* ============================================================
     ALMACÉN DE CONTADORES CON NOMBRE
     ============================================================ */
  function nctr(perm) {
    if (!perm) return {};
    if (!perm.nctr || typeof perm.nctr !== 'object') perm.nctr = {};
    return perm.nctr;
  }
  function nGet(perm, name) { return Math.max(0, Number(nctr(perm)[low(name)]) || 0); }
  function nSet(perm, name, n) { nctr(perm)[low(name)] = Math.max(0, Math.round(Number(n) || 0)); return nGet(perm, name); }
  function nAdd(perm, name, n) { return nSet(perm, name, nGet(perm, name) + (Number(n) || 0)); }
  function nRemove(perm, name, n) {
    const k = Math.max(0, Math.round(Number(n) || 0));
    if (!k || nGet(perm, name) < k) return false;
    nSet(perm, name, nGet(perm, name) - k);
    return true;
  }

  const TOME = /^tome of legends$/;
  const WISH = /^wishclaw talisman$/;
  const MYOJIN = /^myojin of night's reach$/;
  const NINE = /^nine-lives familiar$/;
  const BANNER = /^banner of kinship$/;
  const HELIOD = /^heliod's punishment$/;
  const MAZE = /^mazemind tome$/;

  function subtypes(card) {
    const t = String((card && card.type) || '');
    const i = t.search(/[\u2014\u2013]|--/);
    if (i < 0) return [];
    return t.slice(i).replace(/^[\u2014\u2013-]+/, '').trim().split(/\s+/).filter(Boolean);
  }

  /* ============================================================
     1 · ETB: contadores iniciales
     ============================================================ */
  function enter(P, perm) {
    if (!P || !perm || !perm.card || perm._ctrnEtb) return 0;
    perm._ctrnEtb = true;
    const nm = low(perm.card.name);
    let n = 0;
    if (TOME.test(nm)) { nAdd(perm, 'page', 1); n = 1; }
    else if (WISH.test(nm)) { nAdd(perm, 'wish', 3); n = 3; }
    else if (MYOJIN.test(nm)) { nAdd(perm, 'divinity', 1); syncMyojin(perm); n = 1; }
    else if (NINE.test(nm)) { nAdd(perm, 'revival', 8); n = 8; }
    else if (HELIOD.test(nm)) { nAdd(perm, 'task', 4); n = 4; }
    else if (BANNER.test(nm)) {
      const type = commonType(P, perm);
      perm._ctrnType = type;
      const count = type ? (P.bf || []).filter(x => x !== perm && isCrea(x) && subtypes(x.card).some(s => low(s) === low(type))).length : 0;
      nAdd(perm, 'fellowship', count);
      log(T('ctr.banner', { c: nameOf(perm), n: count, t: type || '—' }), who(P));
      n = count;
    }
    if (n && TOME.test(nm)) log(T('ctr.page', { c: nameOf(perm) }), who(P));
    return n;
  }

  function commonType(P, self) {
    const counts = {};
    (P.bf || []).forEach(x => {
      if (!x || x === self || !isCrea(x)) return;
      subtypes(x.card).forEach(s => { const k = low(s); counts[k] = (counts[k] || 0) + 1; });
    });
    let best = '', n = 0;
    Object.keys(counts).forEach(k => { if (counts[k] > n) { best = k; n = counts[k]; } });
    return best;
  }

  /* ============================================================
     2 · TOME OF LEGENDS: page al atacar
     ============================================================ */
  function tomeTick(P, attackers) {
    if (!P || !P.bf) return 0;
    const list = Array.isArray(attackers) ? attackers.filter(Boolean) : [];
    if (!list.length) return 0;
    const tome = P.bf.find(x => x && x.card && TOME.test(low(x.card.name)));
    if (!tome) return 0;
    if (tome._ctrnTurn === G.turnNo) return 0;
    tome._ctrnTurn = G.turnNo;
    nAdd(tome, 'page', 1);
    log(T('ctr.page', { c: nameOf(tome) }), who(P));
    return 1;
  }

  /* ============================================================
     3 · ESTÁTICOS: Myojin indestructible, Banner +1/+1
     ============================================================ */
  function syncMyojin(perm) {
    if (!perm || !perm.card) return false;
    const has = nGet(perm, 'divinity') > 0;
    const kw = (perm.card.kw || []).map(low);
    const at = kw.indexOf('indestructible');
    if (has && at < 0) perm.card = Object.assign({}, perm.card, { kw: (perm.card.kw || []).concat(['indestructible']) });
    else if (!has && at >= 0) perm.card = Object.assign({}, perm.card, { kw: (perm.card.kw || []).filter(k => low(k) !== 'indestructible') });
    return has;
  }

  function bannerStatics(P) {
    if (!P || !P.bf) return 0;
    const want = new Map();
    P.bf.forEach(b => {
      if (!b || !b.card || !BANNER.test(low(b.card.name))) return;
      const t = low(b._ctrnType || '');
      if (!t) return;
      const c = nGet(b, 'fellowship');
      P.bf.forEach(x => {
        if (!x || x === b || !isCrea(x)) return;
        if (!subtypes(x.card).some(s => low(s) === t)) return;
        want.set(x, (want.get(x) || 0) + c);
      });
    });
    let n = 0;
    P.bf.forEach(x => {
      if (!x || !x.card) return;
      const w = want.get(x) || 0;
      const have = Number(x._ctrnBan) || 0;
      if (w === have) return;
      const d = w - have;
      x.a = (Number(x.a) || 0) + d;
      x.b = (Number(x.b) || 0) + d;
      x._ctrnBan = w;
      n++;
    });
    return n;
  }

  function updateStatics(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.forEach(x => { if (x && x.card && MYOJIN.test(low(x.card.name))) { syncMyojin(x); n++; } });
    return bannerStatics(P) + n;
  }

  /* ============================================================
     4 · HABILIDADES ACTIVADAS
     ============================================================ */
  function abilitiesOf(perm) {
    if (!perm || !perm.card) return [];
    const nm = low(perm.card.name);
    const out = [];
    if (TOME.test(nm)) out.push({ key: 'tome', cost: '{1}, {T}, remove a page counter', eff: 'Draw a card.' });
    if (WISH.test(nm)) out.push({ key: 'wish', cost: '{1}, {T}, remove a wish counter', eff: 'Search your library for a card, put it into your hand, then shuffle. An opponent gains control of this artifact.' });
    if (MYOJIN.test(nm)) out.push({ key: 'myojin', cost: 'Remove a divinity counter', eff: "Each opponent discards their hand." });
    if (MAZE.test(nm)) {
      out.push({ key: 'mazeScry', cost: '{T}, put a page counter', eff: 'Scry 1.' });
      out.push({ key: 'mazeDraw', cost: '{2}, {T}, put a page counter', eff: 'Draw a card.' });
    }
    if (HELIOD.test(nm)) out.push({ key: 'heliod', cost: '{T}, remove a task counter', eff: 'Then if it has no task counters on it, destroy this Aura.' });
    return out;
  }

  const MANA = { tome: '{1}', wish: '{1}', mazeDraw: '{2}' };
  const CNTR = { tome: 'page', wish: 'wish', myojin: 'divinity', heliod: 'task' };

  /* el motor anexa con `equipTo` (y `attachTo`); `attached` es el campo de
     las fichas Rol. Se miran los tres. */
  /* el huésped puede ser de cualquiera de los dos lados: un Aura se puede
     lanzar sobre una criatura del rival. Se busca en ambos campos. */
  function hostOf(P, aura) {
    if (!aura) return null;
    const id = [aura.equipTo, aura.attachTo, aura.attached].find(x => x != null);
    if (id == null) return null;
    const sides = [P, G && G.you, G && G.ai];
    for (let i = 0; i < sides.length; i++) {
      const S = sides[i];
      if (!S || !Array.isArray(S.bf)) continue;
      const hit = S.bf.find(x => x && x !== aura && x.id === id);
      if (hit) return hit;
    }
    return null;
  }

  function canPayMana(P, mana) {
    try { return typeof canPay === 'function' && typeof costOf === 'function' ? !!canPay(P, costOf({ mana: mana }), 0) : true; }
    catch (e) { return false; }
  }

  function canActivate(P, perm, key) {
    if (!P || !perm || !perm.card || !G || G.over) return false;
    if (P === G.you && G.turn !== 'you') return false;
    if (!abilitiesOf(perm).some(a => a.key === key)) return false;
    const tap = key !== 'myojin';
    if (tap && (perm.tapped || (isCrea(perm) && perm.summoning))) return false;
    const ck = CNTR[key];
    if (ck && nGet(perm, ck) <= 0) return false;
    if (MANA[key] && !canPayMana(P, MANA[key])) return false;
    if (key === 'myojin' && perm._ctrnTurn === G.turnNo) return false;
    if (key === 'heliod') {
      const host = hostOf(P, perm);
      if (!host || host.tapped || host.summoning) return false;
    }
    return true;
  }

  function payManaFor(P, mana) {
    if (!mana) return true;
    try { return typeof payMana === 'function' && typeof costOf === 'function' ? !!payMana(P, costOf({ mana: mana }), 0) : true; }
    catch (e) { return false; }
  }

  /* mejor carta de la biblioteca: la de más valor de maná que no sea tierra */
  function bestInLib(P) {
    const lib = (P && P.lib) || [];
    let best = -1, score = -1;
    lib.forEach((nm, i) => {
      let c = null;
      try { c = typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null; } catch (e) { c = null; }
      const land = c ? !!c.land : false;
      const s = (land ? 0 : 10) + (Number(c && (c.cmc != null ? c.cmc : c.mv)) || 0);
      if (s > score) { score = s; best = i; }
    });
    return best;
  }

  function shuffle(P) {
    for (let i = ((P && P.lib) || []).length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = P.lib[i]; P.lib[i] = P.lib[j]; P.lib[j] = t;
    }
  }

  function mazeTick(P, perm) {
    const n = nctr(perm);
    if ((Number(n.page) || 0) < 4) return false;
    P.bf = (P.bf || []).filter(x => x !== perm);
    P.exile = P.exile || [];
    if (!perm.token && perm.name) P.exile.push(perm.name);
    P.life = (Number(P.life) || 0) + 4;
    log(T('ctr.mazeExile', { c: nameOf(perm) }), who(P));
    return true;
  }

  function activate(P, perm, key) {
    if (!canActivate(P, perm, key)) {
      if (P === G.you && typeof toast === 'function') toast(T('ctr.need', { c: nameOf(perm) }));
      return false;
    }
    if (!payManaFor(P, MANA[key])) return false;
    const nm = nameOf(perm);

    if (key === 'tome') {
      perm.tapped = true;
      nRemove(perm, 'page', 1);
      try { if (typeof draw === 'function') draw(P, 1); } catch (e) {}
    } else if (key === 'wish') {
      perm.tapped = true;
      nRemove(perm, 'wish', 1);
      const i = bestInLib(P);
      if (i >= 0) { (P.hand = P.hand || []).push(P.lib.splice(i, 1)[0]); }
      shuffle(P);
      const foe = other(P);
      if (foe && foe.bf) {
        P.bf = (P.bf || []).filter(x => x !== perm);
        foe.bf.push(perm);
      }
      log(T('ctr.wish', { c: nm, p: (foe && foe.name) || 'AI' }), who(P));
    } else if (key === 'myojin') {
      perm._ctrnTurn = G.turnNo;
      nRemove(perm, 'divinity', 1);
      syncMyojin(perm);
      const foe = other(P);
      if (foe && foe.hand) {
        (foe.gy = foe.gy || []).push(...foe.hand);
        foe.hand = [];
      }
      log(T('ctr.divinity', { c: nm }), who(P));
    } else if (key === 'mazeScry' || key === 'mazeDraw') {
      perm.tapped = true;
      nAdd(perm, 'page', 1);
      if (key === 'mazeDraw') { try { if (typeof draw === 'function') draw(P, 1); } catch (e) {} }
      else {
        try {
          if (window.RULES && typeof window.RULES.applyScry === 'function') window.RULES.applyScry(P, 'scry', 1, nm);
        } catch (e) {}
      }
      mazeTick(P, perm);
    } else if (key === 'heliod') {
      const host = hostOf(P, perm);
      if (host) host.tapped = true;
      nRemove(perm, 'task', 1);
      if (nGet(perm, 'task') <= 0) {
        try {
          if (typeof killPermanent === 'function') killPermanent(P, perm);
          else P.bf = (P.bf || []).filter(x => x !== perm);
        } catch (e) {}
      }
      log(T('ctr.task', { c: nm }), who(P));
    } else return false;

    paint();
    return true;
  }

  /* ============================================================
     5 · CAMBIOS EN EL MOTOR
     ============================================================ */
  if (typeof applyTrigger === 'function') {
    const base = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      let r;
      try { r = base.apply(this, arguments); } catch (e) { r = 0; }
      try { if (kind === 'etb' && perm && perm.card) enter(P, perm); } catch (e) {}
      return r;
    };
  }

  if (typeof resolveCombat === 'function') {
    const base = resolveCombat;
    resolveCombat = function (atkP, defP, attackers) {
      const r = base.apply(this, arguments);
      try { tomeTick(atkP, attackers); } catch (e) {}
      return r;
    };
  }

  /* Nine-Lives Familiar: vuelve al campo al final del turno */
  let pending = [];
  function queueReturn(P, perm, n) {
    if (!P || !perm) return;
    const nm = perm.name || (perm.card && perm.card.name);
    if (!nm) return;
    const gi = (P.gy || []).lastIndexOf(nm);
    if (gi >= 0) P.gy.splice(gi, 1);
    pending.push({ P: P, name: nm, n: Math.max(0, n) });
  }

  function flushReturns() {
    const list = pending.slice();
    pending = [];
    list.forEach(it => {
      try {
        if (!it.P || !it.P.bf) return;
        const perm = (typeof instantiate === 'function') ? instantiate(it.name, false, it.P.deck) : null;
        if (!perm) return;
        perm.summoning = true;
        nAdd(perm, 'revival', it.n);
        perm._ctrnEtb = true;
        it.P.bf.push(perm);
        log(T('ctr.revival', { c: nameOf(perm), n: it.n }), who(it.P));
      } catch (e) {}
    });
    if (list.length) paint();
  }

  if (typeof diesTrigger === 'function') {
    const base = diesTrigger;
    diesTrigger = function (P, perm) {
      try {
        if (perm && perm.card && NINE.test(low(perm.card.name))) {
          const n = nGet(perm, 'revival');
          if (n > 0) {
            const r = base.apply(this, arguments);
            queueReturn(P, perm, n - 1);
            return r;
          }
        }
      } catch (e) {}
      return base.apply(this, arguments);
    };
  }

  if (typeof window !== 'undefined') {
    if (!Array.isArray(window.END_TURN_HOOKS)) window.END_TURN_HOOKS = [];
    window.END_TURN_HOOKS.push(() => { try { flushReturns(); } catch (e) {} });
  }

  /* ============================================================
     6 · INSIGNIA «◆» EN LAS CARTAS DEL JUGADOR
     ============================================================ */
  function paintBadges() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    if (!G || !G.you || !Array.isArray(G.you.bf)) return;
    const zone = document.getElementById('jYouBf');
    if (!zone) return;
    zone.querySelectorAll('.bcard[data-perm]').forEach(el => {
      const perm = (G.you.bf || []).find(x => x.id === +el.dataset.perm);
      const abs = perm ? abilitiesOf(perm) : [];
      const any = abs.some(a => canActivate(G.you, perm, a.key));
      let b = el.querySelector('.ctrn-act');
      if (!any) { if (b) b.remove(); return; }
      if (b) return;
      b = document.createElement('button');
      b.className = 'ctrn-act';
      b.type = 'button';
      b.textContent = '\u25c6';
      b.title = T('ctr.abil');
      b.onclick = ev => {
        ev.preventDefault(); ev.stopPropagation();
        const list = abilitiesOf(perm);
        const picker = (window.RULES && window.RULES.picker) || null;
        if (typeof picker !== 'function') { activate(G.you, perm, list[0] && list[0].key); return; }
        picker(T('ctr.abil') + ' · ' + nameOf(perm), nameOf(perm),
          list.map(a => ({ label: `${a.cost} — ${a.eff}`, dis: !canActivate(G.you, perm, a.key), tip: a.eff })),
          i => activate(G.you, perm, list[i].key), null,
          (typeof cardImg === 'function' ? cardImg(perm.card) : ''));
      };
      el.appendChild(b);
    });
  }

  if (typeof renderBoard === 'function') {
    const base = renderBoard;
    renderBoard = function () {
      try { if (G.you) updateStatics(G.you); if (G.ai) updateStatics(G.ai); } catch (e) {}
      const r = base.apply(this, arguments);
      try { paintBadges(); } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.CTRN = {
    version: VERSION,
    nGet, nSet, nAdd, nRemove, nctr,
    enter, commonType, subtypes, tomeTick, bannerStatics, updateStatics, syncMyojin,
    abilitiesOf, canActivate, activate, mazeTick, bestInLib, hostOf,
    queueReturn, flushReturns, pending: () => pending.slice()
  };
})();
