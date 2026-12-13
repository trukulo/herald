/* ============================================================
   rules-ai-instant · la IA lanza instantáneos en tu turno
   ------------------------------------------------------------
   Antes, la IA solo sabía responder con un contrarresto: un
   instantáneo suyo en la mano no se jugaba nunca si tú no lanzabas
   algo que contrarrestar.

   Esta capa añade dos momentos:

     1. Respuesta: cuando un hechizo tuyo entra en la pila, la IA
        mira su mano y responde con un instantáneo útil (matar,
        exiliar, hacer daño o robar). Se engancha con el gancho
        `window.AI_INSTANT.respond` de la pila; el contrarresto
        sigue por su camino de siempre.
     2. Final de tu turno: si la IA tiene un instantáneo útil y tú
        no tienes instantáneos con los que responder, lo lanza al
        cerrar tu turno, antes de pasar al suyo.

   La pila lleva los dos hechizos en orden (el de la IA encima del
   tuyo y se resuelve primero) y a ti se te ofrece responder.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - La IA responde como mucho 2 veces por turno tuyo y no gasta
       instantáneos que solo dan un bono pequeño (+X/+X, ganar vida).
     - No se usan instantáneos con {X} ni con modos.
     - En tu paso final la IA no lanza si tú podrías responder: así
       el cierre del turno no espera a un panel abierto.
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-ai-instant 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const EN = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const nameOf = c => { try { return cardName(c); } catch (e) { return (c && c.name) || ''; } };
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const stackApi = () => (typeof window !== 'undefined' ? window.__stackLayer : null);

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rsai.respond': 'La IA responde con {c}.',
        'rsai.end': 'La IA lanza {c} al final de tu turno.',
        'rsai.skip': 'La IA guarda el instantáneo: no hay un buen objetivo.'
      });
      Object.assign(I18N.en, {
        'rsai.respond': 'The AI responds with {c}.',
        'rsai.end': 'The AI casts {c} at the end of your turn.',
        'rsai.skip': 'The AI keeps the instant: there is no good target.'
      });
      Object.assign(I18N.fr, {
        'rsai.respond': 'L’IA répond avec {c}.',
        'rsai.end': 'L’IA lance {c} à la fin de votre tour.',
        'rsai.skip': 'L’IA garde l’éphémère : pas de bonne cible.'
      });
    }
  } catch (e) {}

  const isCre = c => !!(c && (c.creature || /creature/i.test(String(c.type || ''))));

  /* instantáneo o destello, igual que la pila */
  function isQuick(c) {
    if (!c || c.land) return false;
    if (/instant/i.test(String(c.type || ''))) return true;
    if (((c.kw || [])).some(k => /^flash$/i.test(String(k)))) return true;
    return /\bflash\b(?!back)/i.test(EN(c));
  }

  function isCounter(c) {
    return /counter target (?:[a-z]+ )*spell/i.test(EN(c));
  }

  /* cuánto le interesa a la IA: 3 quita algo, 2 roba, 1 solo bono */
  function instantScore(card) {
    if (!card || isCounter(card)) return 0;
    const o = low(EN(card));
    if (/destroy target|exile target|deals? \d+ damage to (?:target|any target)|fights? target|tap target creature/.test(o)) return 3;
    if (/draw (?:a|one|two|three|four|\d+) cards?/.test(o)) return 2;
    if (/gain \d+ life|gets? \+/.test(o)) return 1;
    return 0;
  }

  /* un «target creature» necesita alguna criatura sobre la mesa */
  function hasCreatureTarget(card) {
    if (!/target (?:[a-z]+ )*creature/.test(low(EN(card)))) return true;
    const g = G;
    const all = [].concat((g.you && g.you.bf) || [], (g.ai && g.ai.bf) || []);
    return all.some(x => isCre(x && x.card));
  }

  function payable(P, card) {
    try {
      if (typeof canPay !== 'function' || typeof costOf !== 'function') return true;
      return !!canPay(P, costOf(card), 0);
    } catch (e) { return true; }
  }

  function playable(P, card) {
    if (!card || !isQuick(card) || isCounter(card)) return false;
    if (/\{X\}/i.test(String(card.mana || ''))) return false;
    if (/choose (one|two|three|both)/i.test(String(card.oracle || card.en || ''))) return false;
    if (instantScore(card) < 2) return false;
    if (!hasCreatureTarget(card)) return false;
    return payable(P, card);
  }

  /* objetivo para el instantáneo: la mejor criatura del rival (o la propia,
     si el texto pide «creature you control»). Sin objetivo, el hechizo se
     resolvería sin efecto. */
  function pickTarget(P, card) {
    if (!P || !card) return null;
    const t = low(EN(card));
    if (!/target/.test(t)) return null;
    const own = /creature you control/.test(t);
    const foe = P === G.you ? G.ai : G.you;
    const cre = x => !!(x && x.card && isCre(x.card) && x.id != null);
    const nonLeg = /nonlegendary/.test(t);
    const legal = x => !(nonLeg && x.card.legendary);
    let list = (own ? (P.bf || []) : (foe.bf || [])).filter(cre).filter(legal);
    if (!list.length) {
      if (nonLeg) return null;            /* sin objetivo legal, no se lanza */
      list = [].concat((foe.bf || []), (P.bf || [])).filter(cre);
    }
    const best = list.slice().sort((a, b) => (Number(b.card.cmc) || 0) - (Number(a.card.cmc) || 0))[0];
    return best ? best.id : null;
  }

  /* el mejor instantáneo de la mano: más interés y, a igualdad, el más caro */
  function chooseInstant(P) {
    if (!P || !Array.isArray(P.hand)) return null;
    let best = null;
    P.hand.forEach((nm, idx) => {
      let c = null;
      try { c = cardOfSafe(nm); } catch (e) { c = null; }
      if (!c || !playable(P, c)) return;
      const score = instantScore(c);
      const cmc = Number(c.cmc || 0);
      if (!best || score > best.score || (score === best.score && cmc > best.cmc)) {
        best = { idx, card: c, score, cmc, name: nm };
      }
    });
    return best;
  }

  /* ¿puede el jugador responder a un hechizo de la IA? */
  function playerCanRespond() {
    const P = G.you;
    if (!P || !Array.isArray(P.hand)) return false;
    return P.hand.some(nm => {
      let c = null;
      try { c = cardOfSafe(nm); } catch (e) { c = null; }
      if (!c) return false;
      if (isCounter(c)) return true;
      return isQuick(c) && payable(P, c);
    });
  }

  /* ---------- 1 · respuesta a un hechizo tuyo ---------- */
  function respond(top) {
    if (!G || G.over || (typeof window !== 'undefined' && window.__simFast)) return false;
    if (!top || top.caster !== 'you') return false;
    const api = stackApi();
    if (!api || typeof api.castAi !== 'function') return false;
    if (G._aiInstantFor === top.id) return false;       /* ya respondió a este hechizo */
    const P = G.ai;
    const pick = chooseInstant(P);
    if (!pick) return false;
    /* como mucho 2 respuestas por turno tuyo */
    if (G._aiInstTurn !== G.turnNo) { G._aiInstTurn = G.turnNo; G._aiInstCount = 0; }
    if ((G._aiInstCount || 0) >= 2) return false;
    G._aiInstantFor = top.id;
    let ok = false;
    try { ok = api.castAi(pick.idx, pickTarget(P, pick.card)); } catch (e) { ok = false; }
    if (ok) {
      G._aiInstCount = (G._aiInstCount || 0) + 1;
      log(T('rsai.respond', { c: nameOf(pick.card) }), 'ai');
    }
    return !!ok;
  }

  /* ---------- 2 · final de tu turno ---------- */
  function endStepCast() {
    if (!G || G.over || G.turn !== 'you') return 0;
    if (typeof window !== 'undefined' && window.__simFast) return 0;
    const api = stackApi();
    if (!api || typeof api.castAi !== 'function') return 0;
    if (api.list && api.list().length) return 0;        /* hay algo en la pila */
    if (playerCanRespond()) return 0;                   /* no dejes un panel abierto */
    const pick = chooseInstant(G.ai);
    if (!pick) return 0;
    let ok = false;
    try { ok = api.castAi(pick.idx, pickTarget(G.ai, pick.card)); } catch (e) { ok = false; }
    if (ok) log(T('rsai.end', { c: nameOf(pick.card) }), 'ai');
    return ok ? 1 : 0;
  }

  if (typeof endTurn === 'function') {
    const endBase = endTurn;
    endTurn = function () {
      try { endStepCast(); } catch (e) {}
      return endBase.apply(this, arguments);
    };
  }

  /* ---------- gancho de la pila ---------- */
  if (typeof window !== 'undefined') {
    window.AI_INSTANT = {
      version: VERSION,
      respond,
      endStepCast,
      chooseInstant,
      pickTarget,
      playable,
      instantScore,
      isQuick,
      playerCanRespond
    };
  }
})();
