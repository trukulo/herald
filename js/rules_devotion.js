/* ============================================================
   rules-devotion · Devoción (THB, 25 cartas)
   ------------------------------------------------------------
   «Your devotion to <color> is the number of mana symbols of
   that color in the mana costs of permanents you control»
   (CR 700.5). El motor no contaba esos símbolos: las cartas con
   «where X is your devotion to …» hacían 0 o nada.

   Esta capa hace cinco cosas:

     1. Cuenta la devoción: símbolos de color en el coste de tus
        permanentes, también los híbridos ({W/U} cuenta en los
        dos). Altar of the Pantheon suma 1 a cada color.
     2. Rebaja el coste de «This spell costs {X} less to cast,
        where X is your devotion to …» envolviendo `costOf`
        (Daybreak Chimera, Drag to the Underworld).
     3. P/T igual a la devoción: Anax, Callaphe, Daxos, Renata y
        Tymaret, envolviendo `bonusOf`.
     4. «As long as your devotion to … is less than N, <criatura>
        isn't a creature»: el permanente deja de ser criatura y
        vuelve a serlo cuando la devoción sube (envuelve
        `renderBoard`).
     5. Efectos con X: «gets -X/-X», «gets -X/-0», «each opponent
        loses X life» (Gray Merchant), «you gain life equal to
        your devotion», «create a number of … tokens equal to your
        devotion» (Reverent Hoplite) y «creatures you control get
        +X/+X» (Klothys's Design). Se resuelven dentro de
        `applySpell`, así que la IA usa las mismas reglas.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - Nyx Lotus (maná igual a la devoción), Thassa's Oracle
       (mirar X y ganar) y el definitivo de Elspeth (−8) quedan
       fuera: necesitan maná, biblioteca o planeswalker.
     - El «-X/-X» es temporal con los campos `tempBoostP` /
       `tempBoostT`, que `herald_rules_fix.js` borra al cerrar el
       turno; si esa capa no está, el efecto dura.
     - Al dejar de ser criatura se cambia una copia de
       `perm.card`; otro efecto que reescriba la carta del mismo
       permanente puede perder esa marca.
     - Athreos, Erebos, Heliod, Klothys, Nylea, Purphoros y
       Thassa se apagan y se encienden bien, pero sus disparos
       siguen resolviéndose aunque no sean criatura (son
       encantamientos).
   ============================================================ */
(() => {
  if (typeof G === 'undefined') return;

  const VERSION = 'rules-devotion 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));

  const COLORS = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'dev.debuff': 'Devoción: {c} recibe -{n}/-{n} hasta el final del turno.',
        'dev.drain': 'Devoción: {p} pierde {n} vidas y tú ganas {n}.',
        'dev.gain': 'Devoción: ganas {n} vidas.',
        'dev.pump': 'Devoción: tus criaturas reciben +{n}/+{n} hasta el final del turno.',
        'dev.tokens': 'Devoción: creas {n} fichas.'
      });
      Object.assign(I18N.en, {
        'dev.debuff': 'Devotion: {c} gets -{n}/-{n} until end of turn.',
        'dev.drain': 'Devotion: {p} loses {n} life and you gain {n}.',
        'dev.gain': 'Devotion: you gain {n} life.',
        'dev.pump': 'Devotion: your creatures get +{n}/+{n} until end of turn.',
        'dev.tokens': 'Devotion: you create {n} tokens.'
      });
      Object.assign(I18N.fr, {
        'dev.debuff': 'Dévotion : {c} reçoit -{n}/-{n} jusqu’à la fin du tour.',
        'dev.drain': 'Dévotion : {p} perd {n} points de vie et vous en gagnez {n}.',
        'dev.gain': 'Dévotion : vous gagnez {n} points de vie.',
        'dev.pump': 'Dévotion : vos créatures reçoivent +{n}/+{n} jusqu’à la fin du tour.',
        'dev.tokens': 'Dévotion : vous créez {n} jetons.'
      });
    }
  } catch (e) {}

  /* «white and black» → ['W','B']; «blue» → ['U'] */
  function colorsIn(text) {
    const m = String(text || '').match(/devotion to ([a-z]+(?: and [a-z]+)?)/i);
    if (!m) return [];
    return m[1].split(/\s+and\s+/i).map(w => COLORS[low(w)]).filter(Boolean);
  }

  /* ============================================================
     1 · CONTAR LA DEVOCIÓN
     ============================================================ */
  function symbolsOf(P, col) {
    let n = 0;
    ((P && P.bf) || []).forEach(x => {
      const mana = x && x.card && x.card.mana;
      if (!mana) return;
      String(mana).replace(/\{([^}]+)\}/g, (all, sym) => {
        if (String(sym).toUpperCase().indexOf(col) >= 0) n++;
        return all;
      });
    });
    return n;
  }

  function altarBonus(P) {
    const altar = ((P && P.bf) || []).some(x => x && x.card &&
      /devotion to each color/i.test(enText(x.card)));
    return altar ? 1 : 0;
  }

  function devotionOf(P, colors) {
    const list = Array.isArray(colors) ? colors : [colors];
    if (!P || !list.length) return 0;
    const extra = altarBonus(P);
    return list.reduce((sum, c) => sum + (c ? symbolsOf(P, c) + extra : 0), 0);
  }

  /* ============================================================
     2 · REBAJA DE COSTE
     ============================================================ */
  function costDevotion(card) {
    const m = enText(card).match(
      /this spell costs? \{x\} less to cast, where x is your devotion to ([a-z]+(?: and [a-z]+)?)/i);
    return m ? colorsIn('devotion to ' + m[1]) : null;
  }

  function casterOf(card) {
    const nm = low(card && card.name);
    if (nm && G.you && (G.you.hand || []).some(n => low(n) === nm)) return G.you;
    if (nm && G.ai && (G.ai.hand || []).some(n => low(n) === nm)) return G.ai;
    return null;
  }

  function costReduction(card, P) {
    const colors = costDevotion(card);
    if (!colors || !colors.length || !P) return 0;
    return devotionOf(P, colors);
  }

  if (typeof costOf === 'function') {
    const costBase = costOf;
    costOf = function (card) {
      const c = costBase.apply(this, arguments);
      try {
        const P = casterOf(card);
        const n = costReduction(card, P);
        if (!c || !n) return c;
        return Object.assign({}, c, { generic: Math.max(0, (c.generic || 0) - n) });
      } catch (e) { return c; }
    };
  }

  /* ============================================================
     3 · P/T IGUAL A LA DEVOCIÓN
     ============================================================ */
  function ptEquals(text) {
    const m = String(text || '').match(
      /[’']s (power|toughness) is equal to your devotion to ([a-z]+(?: and [a-z]+)?)/i);
    if (!m) return null;
    return { kind: low(m[1]) === 'power' ? 'p' : 't', colors: colorsIn('devotion to ' + m[2]) };
  }

  function ownerOfPerm(x) {
    try { if (typeof ownerOf === 'function') return ownerOf(x); } catch (e) {}
    if (G.you && (G.you.bf || []).indexOf(x) >= 0) return G.you;
    if (G.ai && (G.ai.bf || []).indexOf(x) >= 0) return G.ai;
    return null;
  }

  /* lo que hay que sumar para que el total sea la devoción */
  function ptDevotion(x, kind) {
    if (!x || !x.card || !kind) return 0;
    const spec = ptEquals(enText(x.card));
    if (!spec || spec.kind !== kind) return 0;
    const P = ownerOfPerm(x);
    if (!P) return 0;
    const own = Number(spec.kind === 'p' ? x.pow : x.tou) || 0;
    return devotionOf(P, spec.colors) - own;
  }

  if (typeof bonusOf === 'function') {
    const bonusBase = bonusOf;
    bonusOf = function (x, kind) {
      const r = bonusBase.apply(this, arguments) || 0;
      try { return r + ptDevotion(x, kind); } catch (e) { return r; }
    };
  }

  /* ============================================================
     4 · «… isn't a creature» MIENTRAS LA DEVOCIÓN SEA BAJA
     ============================================================ */
  function staticLimit(text) {
    const m = String(text || '').match(
      /as long as your devotion to ([a-z]+(?: and [a-z]+)?) is less than (\d+|[a-z]+), [^.]*?isn't a creature/i);
    if (!m) return null;
    const n = /^\d+$/.test(m[2]) ? +m[2] : (NUM[low(m[2])] || 0);
    if (!n) return null;
    return { colors: colorsIn('devotion to ' + m[1]), n: n };
  }

  function updateType(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.forEach(perm => {
      if (!perm || !perm.card) return;
      const base = perm._devBase || perm.card;
      const spec = staticLimit(enText(base));
      if (!spec) return;
      const off = devotionOf(P, spec.colors) < spec.n;
      if (off && !perm._devOff) {
        if (!perm._devBase) perm._devBase = perm.card;
        perm.card = Object.assign({}, perm._devBase, { creature: false });
        perm._devOff = true;
        n++;
      } else if (!off && perm._devOff) {
        perm.card = perm._devBase || perm.card;
        perm._devOff = false;
        n++;
      }
    });
    return n;
  }

  if (typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      try {
        if (G && G.you) updateType(G.you);
        if (G && G.ai) updateType(G.ai);
      } catch (e) {}
      return rbBase.apply(this, arguments);
    };
  }

  /* ============================================================
     5 · EFECTOS CON X
     ============================================================ */
  function effectSpec(text) {
    const t = String(text || '');
    if (!/your devotion to /i.test(t)) return null;
    const colors = colorsIn(t);
    if (!colors.length) return null;
    if (/get?s? -x\/-x[^.]*where x is your devotion to /i.test(t)) return { kind: 'debuff2', colors };
    if (/get?s? -x\/-0[^.]*where x is your devotion to /i.test(t)) return { kind: 'debuff0', colors };
    if (/each opponent loses x life[^.]*where x is your devotion to /i.test(t)) return { kind: 'drain', colors };
    if (/you gain life equal to your devotion to /i.test(t)) return { kind: 'lifegain', colors };
    if (/creates? a number of [^.]*?equal to your devotion to /i.test(t)) return { kind: 'tokens', colors };
    if (/creatures you control get \+x\/\+x until end of turn[^.]*where x is your devotion to /i.test(t)) return { kind: 'pump', colors };
    return null;
  }

  function buff(x, p, t) {
    if (!x) return;
    if (p) { x.a = (x.a || 0) + p; x.tempBoostP = (x.tempBoostP || 0) + p; }
    if (t) { x.b = (x.b || 0) + t; x.tempBoostT = (x.tempBoostT || 0) + t; }
  }

  function doDebuff(P, n, both) {
    const pool = typeof bestTargets === 'function' ? bestTargets(P, 'foe') : [];
    const tg = pool && pool[0];
    if (!tg || !n) return false;
    if (both) buff(tg, -n, -n); else buff(tg, -n, 0);
    log(T('dev.debuff', { n: n, c: nameOf(tg) }), who(P));
    try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
    paint();
    return true;
  }

  function doDrain(P, n) {
    const foe = P === G.you ? G.ai : G.you;
    if (!foe || !n) return false;
    foe.life -= n;
    P.life += n;                       /* «You gain life equal to the life lost this way» */
    log(T('dev.drain', { n: n, p: foe.name }), who(P));
    paint();
    return true;
  }

  function doLife(P, n) {
    if (!P || !n) return false;
    P.life += n;
    log(T('dev.gain', { n: n, p: P.name }), who(P));
    paint();
    return true;
  }

  function doPump(P, n) {
    if (!P || !n) return false;
    const list = (P.bf || []).filter(isCrea);
    list.forEach(x => { x.a = (x.a || 0) + n; x.b = (x.b || 0) + n; x.tempBoost = (x.tempBoost || 0) + n; });
    log(T('dev.pump', { n: n }), who(P));
    paint();
    return list.length > 0;
  }

  if (typeof applySpell === 'function') {
    const aplBase = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      if (!P || !card) return aplBase.apply(this, arguments);
      let spec = null;
      try { spec = effectSpec(enText(card)); } catch (e) { spec = null; }
      if (!spec) return aplBase.apply(this, arguments);
      const n = devotionOf(P, spec.colors);
      if (spec.kind === 'debuff2') return doDebuff(P, n, true);
      if (spec.kind === 'debuff0') return doDebuff(P, n, false);
      if (spec.kind === 'drain') return doDrain(P, n);
      if (spec.kind === 'lifegain') return doLife(P, n);
      if (spec.kind === 'pump') return doPump(P, n);
      if (spec.kind === 'tokens') {
        /* «create a number of … equal to your devotion» → «create N …»:
           el motor ya sabe leer y crear las fichas */
        const next = enText(card).replace(
          /creates? a number of ([^.]*?) equal to your devotion to [a-z]+(?: and [a-z]+)?\.?/i,
          (all, body) => 'create ' + n + ' ' + body + '.');
        log(T('dev.tokens', { n: n }), who(P));
        return aplBase.call(this, P, Object.assign({}, card, { oracle: next }), srcName, quiet, arguments[4]);
      }
      return aplBase.apply(this, arguments);
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.DEVOTION = {
    version: VERSION, colorsIn, symbolsOf, devotionOf, costDevotion, costReduction,
    ptEquals, ptDevotion, staticLimit, updateType, effectSpec, doDebuff, doDrain, doLife, doPump
  };
})();
