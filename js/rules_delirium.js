/* ============================================================
   rules-delirium · Delirium (DSK, 20 cartas)
   ------------------------------------------------------------
   «Delirium — <frase>» se activa si hay cuatro o más tipos de
   carta entre las cartas de tu cementerio.

   1. Condición: `gyTypes` cuenta los tipos distintos del
      cementerio (una criatura artefacto suma dos, como en Magic).
   2. Cláusula condicional de un hechizo: «Delirium — If there are
      four or more card types …, <efecto>.» El motor resuelve el
      hechizo sin la cláusula y, si la condición se cumple, la
      cláusula se resuelve aparte.
   3. Rebaja de coste: «Delirium — This spell costs {2} less to
      cast as long as …» (Drag to the Roots).
   4. Disparo condicional: «Whenever …, if there are four or more
      card types …, <efecto>» y «Whenever … while there are four
      or more …» no se disparan si la condición no se cumple.
   5. Bonus estático: «gets +1/+1 and has vigilance as long as
      there are four or more …» se aplica y se quita al pintar, y
      «can't attack or block unless …» deja la criatura sin
      bloquear.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - «Choose one … choose one or more instead» (Let's Play a
       Game) resuelve solo el primer modo.
     - «Instead search your library for any card» (Demonic
       Counsel) suma la cláusula al efecto normal.
     - Las habilidades activadas desde el cementerio (Balustrade
       Wurm, Resurrected Cultist) y la restricción de atacar
       (Patchwork Beastie) no se leen: falta la mesa del cementerio.
     - El bonus estático se recalcula al pintar, no al instante.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-delirium 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };

  const TYPES = ['creature', 'artifact', 'enchantment', 'instant', 'sorcery', 'land', 'planeswalker', 'battle', 'kindred', 'tribal'];

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'dl.on': 'Delirium activo: {n} tipos de carta en el cementerio.',
        'dl.off': 'Delirium inactivo: solo {n} tipos de carta en el cementerio.',
        'dl.discount': 'Delirium: {c} cuesta {n} menos.'
      });
      Object.assign(I18N.en, {
        'dl.on': 'Delirium on: {n} card types in your graveyard.',
        'dl.off': 'Delirium off: only {n} card types in your graveyard.',
        'dl.discount': 'Delirium: {c} costs {n} less.'
      });
      Object.assign(I18N.fr, {
        'dl.on': 'Délire actif : {n} types de carte au cimetière.',
        'dl.off': 'Délire inactif : seulement {n} types de carte au cimetière.',
        'dl.discount': 'Délire : {c} coûte {n} de moins.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · LA CONDICIÓN
     ============================================================ */
  function cardTypes(card) {
    const type = low(card && card.type);
    if (!type) return [];
    return TYPES.filter(k => new RegExp('\\b' + k + '\\b').test(type));
  }

  function gyList(P) {
    return ((P && P.gy) || []).map(x => (x && x.card) || (typeof x === 'string' ? (typeof cardOfSafe === 'function' ? cardOfSafe(x) : null) : x) || x);
  }

  function gyTypes(P) {
    const set = Object.create(null);
    gyList(P).forEach(x => {
      const card = (x && x.card) || x;
      cardTypes(card).forEach(k => { set[k] = 1; });
    });
    return Object.keys(set);
  }

  function deliriumOn(P) {
    return gyTypes(P).length >= 4;
  }

  /* ============================================================
     2 · CLÁUSULA CONDICIONAL DE UN HECHIZO
     ============================================================ */
  const CONDLINE = /if there are four or more card types among cards in your graveyard,/i;

  function splitDelirium(text) {
    const t = String(text || '');
    if (!/delirium\s*[—-]/i.test(t) || !CONDLINE.test(t)) return null;
    const lines = t.split(/\r?\n/);
    const idx = lines.findIndex(l => /delirium\s*[—-]/i.test(l) && CONDLINE.test(l));
    if (idx < 0) return null;
    const line = lines[idx];
    const j = line.indexOf(',', line.search(CONDLINE)) + 1;
    const effect = line.slice(j).trim().replace(/^[-\s]+/, '');
    const before = line.slice(0, line.search(/delirium\s*[—-]/i)).trim();
    const base = lines.filter((l, i) => i !== idx)
      .concat(before ? [before] : []).join('\n').trim();
    if (!effect) return null;
    return { base: base, effect: effect };
  }

  function spellText(card, text) {
    return Object.assign({}, card, { en: text, oracle_en: text, oracle: text });
  }

  /* ============================================================
     3 · REBAJA DE COSTE
     ============================================================ */
  function costReduction(card, P) {
    const t = low(enText(card));
    if (!/delirium/.test(t)) return 0;
    const m = t.match(/delirium\s*[—-]\s*this spell costs \{(\d+)\} less to cast as long as there are four or more card types/);
    if (!m) return 0;
    return deliriumOn(P) ? +m[1] : 0;
  }

  function casterOf(card) {
    const nm = low(card && card.name);
    for (const P of [G.you, G.ai]) {
      if (!P) continue;
      if ((P.hand || []).some(x => low((x && x.name) || x) === nm)) return P;
      if ((P.gy || []).some(x => low((x && x.name) || x) === nm)) return P;
    }
    return G.turn === 'ai' ? G.ai : G.you;
  }

  if (typeof costOf === 'function') {
    const costBase = costOf;
    costOf = function (card) {
      const c = costBase.apply(this, arguments);
      try {
        const P = casterOf(card);
        const n = costReduction(card, P);
        if (n && c && typeof c === 'object') {
          c.generic = Math.max(0, (Number(c.generic) || 0) - n);
          log(T('dl.discount', { c: (card && card.name) || '', n: n }), who(P));
        }
      } catch (e) {}
      return c;
    };
  }

  /* ============================================================
     4 · DISPARO CONDICIONAL
     ============================================================ */
  function gateTrigger(P, perm) {
    if (!perm || !perm.card) return false;
    const t = enText(perm.card);
    if (!/delirium/i.test(t)) return false;
    if (!/whenever|when |at the beginning/i.test(t)) return false;
    if (!/four or more card types/i.test(t)) return false;
    if (deliriumOn(P)) return false;
    if (/instead|choose one/i.test(t)) return false;
    return true;
  }

  /* ============================================================
     5 · BONUS ESTÁTICO
     ============================================================ */
  function staticBonus(perm) {
    const t = low(enText(perm && (perm._dlBase || perm.card)));
    if (!/delirium/.test(t) || !/four or more card types/.test(t)) return null;
    const m = t.match(/gets \+(\d+)\/\+(\d+)(?: and has ([a-z ]+?))? as long as there are four or more card types/);
    const cant = /can't attack or block unless there are four or more card types/.test(t);
    if (!m && !cant) return null;
    return { a: m ? +m[1] : 0, b: m ? +m[2] : 0, kw: m && m[3] ? m[3].trim() : '', cant: cant };
  }

  const ownerOfPerm = x => {
    try { if (typeof ownerOf === 'function') return ownerOf(x); } catch (e) {}
    if (G.you && (G.you.bf || []).indexOf(x) >= 0) return G.you;
    if (G.ai && (G.ai.bf || []).indexOf(x) >= 0) return G.ai;
    return null;
  };

  function applyStatic(perm) {
    const spec = staticBonus(perm);
    if (!spec) return 0;
    const on = deliriumOn(ownerOfPerm(perm));
    let n = 0;
    if (perm._dlBase === undefined) {
      perm._dlBase = perm.card;
      perm._dlA = Number(perm.a) || 0;
      perm._dlB = Number(perm.b) || 0;
    }
    const a = perm._dlA + (on ? spec.a : 0);
    const b = perm._dlB + (on ? spec.b : 0);
    if (perm.a !== a) { perm.a = a; n++; }
    if (perm.b !== b) { perm.b = b; n++; }
    const kw = low(spec.kw);
    const want = [];
    if (on && kw) want.push(kw);
    if (!on && spec.cant) want.push("can't block");
    const base = (perm._dlBase.kw || []).map(low);
    const have = (perm.card.kw || []).map(low);
    const need = base.filter(k => k !== "can't block" && want.indexOf(k) < 0).concat(want.filter(k => base.indexOf(k) < 0));
    if (need.length !== have.length || need.some(k => have.indexOf(k) < 0)) {
      perm.card = Object.assign({}, perm._dlBase, { kw: need });
      n++;
    }
    return n;
  }

  function updateStatics(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.forEach(x => { if (x && x.card) n += applyStatic(x); });
    return n;
  }

  /* ============================================================
     GANCHOS
     ============================================================ */
  if (typeof applyTrigger === 'function') {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm) {
      try { if (gateTrigger(P, perm)) return 0; } catch (e) {}
      return trigBase.apply(this, arguments);
    };
  }

  if (typeof applySpell === 'function') {
    const aplBase = applySpell;
    applySpell = function (P, card) {
      if (!P || !card) return aplBase.apply(this, arguments);
      let sp = null;
      try { sp = splitDelirium(enText(card)); } catch (e) { sp = null; }
      if (!sp) return aplBase.apply(this, arguments);
      const quiet = arguments[3];
      const src = arguments[2];
      const r = aplBase.call(this, P, spellText(card, sp.base), src, quiet);
      try {
        if (deliriumOn(P)) {
          log(T('dl.on', { n: gyTypes(P).length }), who(P));
          aplBase.call(this, P, spellText(card, sp.effect), src, quiet);
          paint();
        } else log(T('dl.off', { n: gyTypes(P).length }), who(P));
      } catch (e) {}
      return r;
    };
  }

  if (typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      try {
        if (G.you) updateStatics(G.you);
        if (G.ai) updateStatics(G.ai);
      } catch (e) {}
      return rbBase.apply(this, arguments);
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.DELIRIUM = {
    version: VERSION, cardTypes, gyTypes, deliriumOn, splitDelirium, costReduction,
    gateTrigger, staticBonus, applyStatic, updateStatics
  };
})();
