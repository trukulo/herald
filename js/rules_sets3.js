/* ============================================================
   rules-sets 3 · tercera tanda de mecánicas de sets modernos
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-sets 2`:

     1. Mutar (IKO): si la criatura trae coste de mutar y hay una
        criatura propia no humana, se puede lanzar por ese coste.
        El permanente nuevo se fusiona con el anfitrión: el de
        mutar queda encima (su fuerza y resistencia), las
        habilidades de las dos cartas valen y se dispara «whenever
        this creature mutates».
     2. Casos (MKM): «To solve — …» y «Solved — …». El caso
        entra sin la parte resuelta; en el mantenimiento de su
        dueño se comprueba la condición y, si se cumple, el texto
        «Solved» pasa a valer.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Mutar: la carta de mutar se pone siempre encima y la
       elección es automática (se muta si el coste de mutar se
       puede pagar y no es más caro que el coste normal).
     - La condición del caso se comprueba al empezar el turno,
       no al final del turno anterior.
     - Una condición que el lector no entiende deja el caso sin
       resolver y deja una línea en el registro.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 3';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = x => String((x && x.card && (x.card.en || x.card.oracle || x.card.oracle_en)) || (x && (x.en || x.oracle)) || '');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const typeOf = x => low((x && x.card && (x.card.type || x.card.type_line)) || '');
  const isCrea = x => (typeof isCreature === 'function' ? isCreature(x) : /\bcreature\b/.test(typeOf(x)));
  const otherSide = P => (P === G.you ? G.ai : G.you);

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs3.mutate': 'Mutar ({cost}): {c} se fusiona con {t}.',
        'rs3.mutateTrig': 'Se dispara «whenever this creature mutates» de {c} (x{n}).',
        'rs3.mutateNo': 'No hay criatura propia no humana para mutar: se lanza normal.',
        'rs3.case': 'Caso {c} resuelto.',
        'rs3.caseNo': 'Caso {c}: no se entiende la condición «{s}».'
      });
      Object.assign(I18N.en, {
        'rs3.mutate': 'Mutate ({cost}): {c} merges with {t}.',
        'rs3.mutateTrig': '{c} mutates: its "whenever this creature mutates" trigger fires (x{n}).',
        'rs3.mutateNo': 'No non-Human creature you own: cast normally.',
        'rs3.case': 'Case {c} is solved.',
        'rs3.caseNo': 'Case {c}: the condition 「{s}」 is not understood.'
      });
      Object.assign(I18N.fr, {
        'rs3.mutate': 'Mutation ({cost}) : {c} fusionne avec {t}.',
        'rs3.mutateTrig': '{c} mute : son déclencheur « whenever this creature mutates » se résout (x{n}).',
        'rs3.mutateNo': 'Aucune créature non-humaine : lancement normal.',
        'rs3.case': 'L’affaire {c} est résolue.',
        'rs3.caseNo': 'Affaire {c} : la condition 「{s}」 n’est pas comprise.'
      });
    }
  } catch (e) {}

  /* ============================================================
     1 · MUTAR
     ============================================================ */
  function mutateCostOf(card) {
    const t = txtOf(card);
    const m = t.match(/\bmutate\s+((?:\{[^}]*\})+)/i);
    return m ? m[1] : '';
  }

  function costValue(mana) {
    const syms = String(mana || '').match(/\{[^}]*\}/g) || [];
    let n = 0;
    syms.forEach(sym => {
      const s = sym.slice(1, -1).toUpperCase();
      if (/^\d+$/.test(s)) n += Number(s);
      else if (s === 'X') n += 0;
      else n += 1;
    });
    return n;
  }

  const isHuman = x => /\bhuman\b/.test(typeOf(x));

  /* «target non-Human creature you own» */
  function mutateHosts(P) {
    return (((P && P.bf) || [])).filter(x => x && isCrea(x) && !isHuman(x));
  }
  function pickMutateHost(P) {
    const list = mutateHosts(P);
    if (!list.length) return null;
    return list.slice().sort((a, b) => {
      const pa = (a.pow || 0) + (a.tou || 0), pb = (b.pow || 0) + (b.tou || 0);
      return pb - pa;
    })[0];
  }

  /* quita la línea «Mutate {…} (…recordatorio…)»: no es una habilidad */
  function stripMutateLine(text) {
    return String(text || '')
      .replace(/\bmutate\s+(?:\{[^}]*\})+\s*\([^)]*\)/gi, ' ')
      .replace(/(^|\n)\s*mutate\s+(?:\{[^}]*\})+\s*/gi, '$1')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{2,}/g, '\n')
      .trim();
  }

  function componentsOf(perm) {
    if (perm && Array.isArray(perm._mutCards) && perm._mutCards.length) return perm._mutCards.slice();
    return (perm && perm.card) ? [perm.card] : [];
  }

  function mergedOracle(parts) {
    return parts.map(c => stripMutateLine(txtOf(c))).filter(Boolean).join('\n');
  }

  function mergedKw(parts) {
    const out = [];
    parts.forEach(c => (c.kw || []).forEach(k => { const v = low(k); if (out.indexOf(v) < 0) out.push(v); }));
    return out;
  }

  /* fusiona `perm` (la carta que acaba de entrar) con `host`; el de mutar va encima */
  function mergeMutate(P, perm, host) {
    if (!P || !perm || !host) return null;
    const i = (P.bf || []).indexOf(perm);
    if (i >= 0) P.bf.splice(i, 1);
    const parts = componentsOf(host).concat([perm.card]);
    const oracle = mergedOracle(parts);
    host.card = Object.assign({}, perm.card, {
      oracle, en: oracle, kw: mergedKw(parts)
    });
    host.pow = Number(perm.card.pow) || 0;
    host.tou = Number(perm.card.tou) || 0;
    host._mutCards = parts;
    host._mut = (host._mut || 0) + 1;
    log(T('rs3.mutate', { cost: mutateCostOf(perm.card) || '', c: nameOf(perm), t: nameOf(host) }), who(P));
    return host;
  }

  /* «Whenever this creature mutates, …» con X = veces que ha mutado */
  function mutateTriggers(P, perm) {
    if (!P || !perm || !perm.card) return 0;
    const times = perm._mut || 1;
    let n = 0;
    String(perm.card.oracle || '').split(/[.\n]/).forEach(raw => {
      const s = raw.trim();
      if (!/whenever this creature mutates/i.test(s)) return;
      let text = s.replace(/,?\s*where X is the number of times this creature has mutated/gi, '')
        .replace(/\bX\b/g, String(times));
      try {
        applySpell(P, Object.assign({}, perm.card, { oracle: text + '.' }), nameOf(perm), true, perm);
        n++;
      } catch (e) {}
    });
    if (n) log(T('rs3.mutateTrig', { c: nameOf(perm), n: times }), who(P));
    return n;
  }

  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      if (asCommander) return playBase.apply(this, arguments);
      const nm = P && P.hand ? P.hand[idx] : null;
      let c = null;
      try { c = nm ? cardOfSafe(nm) : null; } catch (e) { c = null; }
      const mcost = c && c.creature ? mutateCostOf(c) : '';
      if (!mcost) return playBase.apply(this, arguments);

      const host = pickMutateHost(P);
      let useMutate = false;
      if (host) {
        const costCard = Object.assign({}, c, { mana: mcost });
        try {
          useMutate = typeof canPay !== 'function' || canPay(P, costOf(costCard), 0);
        } catch (e) { useMutate = true; }
        if (useMutate) useMutate = costValue(mcost) <= costValue(c.mana || '');
      }
      if (!useMutate) {
        if (!host) log(T('rs3.mutateNo'), who(P));
        return playBase.apply(this, arguments);
      }

      const ids = {};
      ((P && P.bf) || []).forEach(x => { ids[x.id] = true; });
      const had = c.mana;
      c.mana = mcost;
      let ok = false;
      try { ok = playBase.apply(this, arguments); } finally { c.mana = had; }
      if (!ok) return false;
      const perm = ((P.bf || [])).find(x => !ids[x.id] && x.card && low(x.card.name) === low(c.name));
      if (perm && (P.bf || []).indexOf(host) >= 0) {
        try {
          mergeMutate(P, perm, host);
          mutateTriggers(P, host);
          try { renderBoard(); } catch (e) {}
        } catch (e) {}
      }
      return true;
    };
  }

  /* ============================================================
     2 · CASOS (MKM)
     ============================================================ */
  function isCase(card) {
    return /\bcase\b/.test(low((card && (card.type || card.type_line)) || ''));
  }

  /* separa el texto: parte normal, condición y parte resuelta */
  function caseInfo(card) {
    if (!card || !isCase(card)) return null;
    const t = String(card.en || card.oracle || card.oracle_en || '');
    if (!t || !/to solve/i.test(t)) return null;
    const solvedIdx = t.search(/(?:^|\n)\s*solved\s*[—–-]/i);
    const before = solvedIdx >= 0 ? t.slice(0, solvedIdx) : t;
    const solvedText = solvedIdx >= 0
      ? t.slice(solvedIdx).replace(/^[\s\S]*?solved\s*[—–-]\s*/i, '').trim()
      : '';
    const solveIdx = before.search(/to solve\s*[—–-]/i);
    const base = solveIdx >= 0 ? before.slice(0, solveIdx).trim() : before.trim();
    let cond = solveIdx >= 0 ? before.slice(solveIdx).replace(/^to solve\s*[—–-]\s*/i, '').trim() : '';
    cond = cond.replace(/\([^)]*\)/g, ' ').replace(/\.\s*$/, '').replace(/\s{2,}/g, ' ').trim();
    return { base, cond, solvedText, raw: t };
  }

  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  function numOf(w) {
    const s = low(w);
    if (/^\d+$/.test(s)) return Number(s);
    return NUM[s] == null ? null : NUM[s];
  }

  function countPermanents(P, word) {
    const w = low(word).replace(/s$/, '');
    return (((P && P.bf) || [])).filter(x => x && x.card && typeOf(x).indexOf(w) >= 0).length;
  }

  /* lee la condición; devuelve true, false o null si no la entiende */
  function caseConditionMet(P, cond) {
    const c = low(String(cond || '')).replace(/\s+/g, ' ').trim();
    if (!c) return null;
    if (/^you have no cards? in hand$/.test(c)) return (((P && P.hand) || []).length === 0);

    let m = c.match(/^you control (?:(\w+) or more|a|an) ([a-z-]+)s?$/);
    if (m) {
      const n = m[1] ? numOf(m[1]) : 1;
      if (n == null) return null;
      return countPermanents(P, m[2]) >= n;
    }
    m = c.match(/^(?:there are )?(\w+) or more cards? in your graveyard$/);
    if (m) {
      const n = numOf(m[1]);
      if (n == null) return null;
      return (((P && P.gy) || []).length >= n);
    }
    m = c.match(/^you have (\w+) or more cards? in (?:your )?hand$/);
    if (m) {
      const n = numOf(m[1]);
      if (n == null) return null;
      return (((P && P.hand) || []).length >= n);
    }
    if (/^a creature (?:you control )?died this turn$|^one or more creatures? died this turn$/.test(c)) {
      return ((G && G._diedThisTurn) || 0) > 0;
    }
    m = c.match(/^(\w+) or more creatures? entered the battlefield under your control this turn$/);
    if (m) {
      const n = numOf(m[1]);
      if (n == null) return null;
      return (((P && P._enteredThisTurn) || 0) >= n);
    }
    return null;
  }

  /* el caso entra sin la parte resuelta */
  function caseEnter(P, perm) {
    if (!P || !perm || !perm.card) return false;
    const info = caseInfo(perm.card);
    if (!info || perm._case) return false;
    perm._case = { cond: info.cond, base: info.base, solvedText: info.solvedText, solved: false };
    const oracle = [info.base, info.cond ? 'To solve — ' + info.cond + '.' : ''].filter(Boolean).join('\n');
    perm.card = Object.assign({}, perm.card, { oracle });
    return true;
  }

  /* ¿el texto resuelto es un disparo? («Whenever …», «When …», «At the beginning …») */
  function isTriggerText(text) {
    return /^\s*(?:whenever|when|at the beginning|at the end)\b/i.test(String(text || ''));
  }

  /* resuelve el caso: su texto «Solved — …» pasa a valer.
     El texto se escribe UNA vez en el texto del permanente: si es continuo, se
     lee de ahí; si es un disparo, lo lanza la capa de disparos. No se resuelve
     a mano aquí, porque entonces el efecto caía dos veces (una al resolver y
     otra al leer el texto). */
  function solveCase(P, perm) {
    if (!P || !perm || !perm._case || perm._case.solved) return false;
    perm._case.solved = true;
    const text = perm._case.solvedText || '';
    log(T('rs3.case', { c: nameOf(perm) }), who(P));
    if (text && perm.card) {
      const base = String(perm._case.base || '').trim();
      const oracle = (base ? base + '\n' : '') + text;
      perm.card = Object.assign({}, perm.card, { oracle, en: oracle });
    }
    try { renderBoard(); } catch (e) {}
    return true;
  }

  function caseCheck(P) {
    let n = 0;
    (((P && P.bf) || [])).forEach(x => {
      if (!x || !x._case || x._case.solved) return;
      let met = null;
      try { met = caseConditionMet(P, x._case.cond); } catch (e) { met = null; }
      if (met === true) { if (solveCase(P, x)) n++; }
      else if (met === null && !x._case.warned) {
        x._case.warned = true;
        log(T('rs3.caseNo', { c: nameOf(x), s: x._case.cond }), who(P));
      }
    });
    return n;
  }

  if (typeof applyTrigger === 'function') {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = trigBase.apply(this, arguments);
      try {
        if (kind === 'etb' && perm && perm.card) {
          caseEnter(P, perm);
          if (perm.card && perm.card.creature && perm.card.creature !== false) P._enteredThisTurn = (P._enteredThisTurn || 0) + 1;
        }
      } catch (e) {}
      return r;
    };
  }

  if (typeof killPermanent === 'function') {
    const killBase = killPermanent;
    killPermanent = function (P, perm) {
      const r = killBase.apply(this, arguments);
      try { if (G) G._diedThisTurn = (G._diedThisTurn || 0) + 1; } catch (e) {}
      return r;
    };
  }

  /* la condición se revisa al empezar el turno de su dueño */
  if (typeof untapAll === 'function') {
    const untapBase = untapAll;
    untapAll = function (P) {
      const r = untapBase.apply(this, arguments);
      try {
        if (P) { P._enteredThisTurn = 0; try { caseCheck(P); } catch (e) {} }
        if (G) G._diedThisTurn = 0;
      } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_SETS3 = {
    version: VERSION,
    mutateCostOf, costValue, mutateHosts, pickMutateHost, stripMutateLine,
    componentsOf, mergedOracle, mergeMutate, mutateTriggers,
    isHuman, caseInfo, isCase, caseConditionMet, caseEnter, solveCase, caseCheck, isTriggerText
  };
})();
