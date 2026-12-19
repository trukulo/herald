/* ============================================================
   rules-drawtrig · «Whenever you draw a card, …»

   Plantilla frecuente que el motor no miraba: el permanente se
   quedaba sin efecto. 17 cartas monocolor de los sets del banco,
   entre ellas Psychic Corrosion (M19), Sphinx's Tutelage (ORI),
   Teferi's Tutelage (M21), Sheoldred (DMU), Jace's Projection (WAR),
   Clinquant Skymage (FDN) y Ominous Seas (IKO).

   Se engancha el robo después de `js/rules_replace.js` y se paga el
   efecto de cada permanente que espera el robo. También se mira el
   «whenever an opponent draws a card, they lose N life» (Sheoldred).

   Aproximaciones:
     - Efectos con «you may pay {N}» (Tolarian Kraken, Nadir Kraken)
       no se pagan: se saltan, para no cobrar maná sin preguntar.
     - «mills two cards» va a la biblioteca del rival sin disparar sus
       propios disparos de cementerio.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof draw !== 'function') return;

  const VERSION = 'rules-drawtrig 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const textOf = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const foeOf = P => (P === G.you ? G.ai : G.you);
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rdt.ctr': '{c}: robar da un contador +1/+1.',
        'rdt.mill': '{c}: el rival muele {n} cartas.',
        'rdt.life': '{c}: ganas {n} de vida al robar.',
        'rdt.pump': '{c}: +{a}/+{b} al robar.',
        'rdt.loyalty': '{c}: +{n} de lealtad al robar.',
        'rdt.drain': '{c}: pierdes {n} de vida al robar.',
      });
      Object.assign(I18N.en, {
        'rdt.ctr': '{c}: drawing gives a +1/+1 counter.',
        'rdt.mill': '{c}: the opponent mills {n} cards.',
        'rdt.life': '{c}: you gain {n} life when you draw.',
        'rdt.pump': '{c}: +{a}/+{b} when you draw.',
        'rdt.loyalty': '{c}: +{n} loyalty when you draw.',
        'rdt.drain': '{c}: you lose {n} life when you draw.',
      });
      Object.assign(I18N.fr, {
        'rdt.ctr': '{c} : piocher donne un marqueur +1/+1.',
        'rdt.mill': '{c} : l’adversaire meule {n} cartes.',
        'rdt.life': '{c} : vous gagnez {n} points de vie en piochant.',
        'rdt.pump': '{c} : +{a}/+{b} en piochant.',
        'rdt.loyalty': '{c} : +{n} de loyauté en piochant.',
        'rdt.drain': '{c} : vous perdez {n} points de vie en piochant.',
      });
    }
  } catch (e) {}

  function millTop(P, n) {
    let k = 0;
    for (let i = 0; i < n && P && (P.lib || []).length; i++) {
      P.gy.push(P.lib.shift());
      k++;
    }
    return k;
  }

  /* el efecto de una frase «whenever you draw a card, …» */
  function payoff(P, x, clause) {
    if (/you may pay/.test(clause)) return false;      /* no se cobra maná sin preguntar */
    let m = clause.match(/put (?:a|one) \+1\/\+1 counter on this creature/);
    if (m) {
      try { if (typeof addCtr === 'function') addCtr(x, 1); else { x.ctr = (x.ctr || 0) + 1; } } catch (e) {}
      log(T('rdt.ctr', { c: nameOf(x) }), who(P));
      return true;
    }
    m = clause.match(/(each|target) opponent mills? (one|two|three|four|five|\d+) cards?/);
    if (m) {
      const n = /^\d+$/.test(m[2]) ? +m[2] : ({ one: 1, two: 2, three: 3, four: 4, five: 5 }[m[2]] || 1);
      const F = foeOf(P);
      if (F) millTop(F, n);
      log(T('rdt.mill', { c: nameOf(x), n }), who(P));
      return true;
    }
    m = clause.match(/you gain (\d+) life/);
    if (m) {
      try { if (typeof gainLife === 'function') gainLife(P, +m[1]); else P.life += +m[1]; } catch (e) { P.life += +m[1]; }
      log(T('rdt.life', { c: nameOf(x), n: m[1] }), who(P));
      return true;
    }
    m = clause.match(/this creature gets \+(\d+)\/\+(\d+) until end of turn/);
    if (m) {
      x.a = (x.a || 0) + +m[1];
      x.b = (x.b || 0) + +m[2];
      x.tempBoostP = (x.tempBoostP || 0) + +m[1];
      x.tempBoostT = (x.tempBoostT || 0) + +m[2];
      log(T('rdt.pump', { c: nameOf(x), a: m[1], b: m[2] }), who(P));
      return true;
    }
    m = clause.match(/put (?:a|one) loyalty counter on ([a-z ,'’-]+)/);
    if (m && (P.bf || []).length) {
      const want = m[1].trim();
      const pw = (P.bf || []).find(z => z && z.card && low(z.card.name).indexOf(want.split(',')[0]) >= 0 && /planeswalker/i.test(String(z.card.type || '')));
      if (pw) { pw.loy = (pw.loy || 0) + 1; log(T('rdt.loyalty', { c: nameOf(pw), n: 1 }), who(P)); return true; }
    }
    return false;
  }

  function onDraw(P) {
    if (!P || !P.bf) return;
    let changed = false;
    (P.bf || []).slice().forEach(x => {
      try {
        if (!x || !x.card) return;
        const o = low(textOf(x.card));
        const at = o.indexOf('whenever you draw a card');
        if (at < 0) return;
        const clause = o.slice(at).split('\n')[0];
        if (payoff(P, x, clause)) changed = true;
      } catch (e) {}
    });
    /* «whenever an opponent draws a card, they lose N life» (Sheoldred) */
    try {
      const F = foeOf(P);
      (F && F.bf || []).forEach(x => {
        if (!x || !x.card) return;
        const m = low(textOf(x.card)).match(/whenever an opponent draws a card,? (?:that player|they) loses? (\d+) life/);
        if (!m) return;
        P.life -= +m[1];
        log(T('rdt.drain', { c: nameOf(x), n: m[1] }), who(P));
        changed = true;
      });
    } catch (e) {}
    if (changed) paint();
  }

  let DEPTH = 0;
  const drawBase = draw;
  draw = function rulesDraw(P, n) {
    const k = n == null ? 1 : n;
    const before = P && P.hand ? P.hand.length : 0;
    const r = drawBase.apply(this, arguments);
    if (k > 0 && DEPTH < 4) {
      /* un disparo por cada carta robada («draw two cards» dispara dos veces) */
      const drawn = P && P.hand ? Math.max(0, P.hand.length - before) : 1;
      DEPTH++;
      try { for (let i = 0; i < Math.min(drawn, 10); i++) onDraw(P); } catch (e) {} finally { DEPTH--; }
    }
    return r;
  };

  /* ---------- API para el banco de pruebas ---------- */
  /* ¿paga `payoff` esta cláusula? (para que el motor base no la resuelva también) */
  function handles(clause) {
    const c = low(clause);
    if (/you may pay/.test(c)) return false;
    return /put (?:a|one) \+1\/\+1 counter on this creature/.test(c)
      || /(each|target) opponent mills? (one|two|three|four|five|\d+) cards?/.test(c)
      || /you gain (\d+) life/.test(c)
      || /this creature gets \+(\d+)\/\+(\d+) until end of turn/.test(c)
      || /put (?:a|one) loyalty counter on /.test(c);
  }
  window.RULES_DRAWTRIG = { version: VERSION, onDraw, handles };
})();
