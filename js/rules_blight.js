/* ============================================================
   rules-blight · «blight N» (Eclipse, 24 cartas)
   ------------------------------------------------------------
   Blight es un coste o un efecto que pone N contadores -1/-1 en
   una criatura que tú controlas. El motor no lo leía: el texto
   quedaba en la carta y no pasaba nada.

   Esta capa (se carga después de `rules_sets` y antes del
   editor) hace tres cosas:

     1. Lee «blight N» (también «blights N» cuando lo hace el
        rival) y pone los contadores de verdad con `addCtr`, que
        ya anula +1/+1 con -1/-1 y deja morir a la criatura.
     2. Elige la criatura que menos pierde: primero una que
        sobreviva (resistencia mayor que N) y, entre esas, la de
        menos valor de maná; si ninguna sobrevive, la de más
        resistencia.
     3. Reescribe la recompensa condicional para que el motor la
        resuelva: «If you do, X» pasa a «X» si el blight se pagó
        y desaparece si no; «If you don't, X» desaparece si se
        pagó y deja «X» si no; «If this spell's additional cost
        was paid» pasa a su efecto, incluido el «instead» de
        Burning Curiosity y Cinder Strike.

   Aproximaciones conscientes (anotadas en PLAN-REGLAS.md):
     - «you may blight N» se acepta solo si hay una criatura que
       sobreviva; no se pregunta al jugador (el motor resuelve
       sin diálogo). La IA usa la misma regla.
     - El coste adicional «blight N or pay {M}» siempre se paga
       con contadores; la alternativa de maná no se cobra.
     - «blight X» (Soul Immolation) cobra X = mayor resistencia
       entre tus criaturas y resuelve el daño con ese número.
     - «Then if it isn't your main phase, blight 2» (Dose of
       Dawnglow) se aplica siempre: no se mira la fase.
     - Los costes de habilidades activadas («{T}, Blight 1: …»)
       no se cobran; solo se quita el coste y se deja el efecto.
     - «each opponent blights N» elige la criatura del rival con
       la misma regla, sin preguntar.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-blight 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
  const num = w => {
    const s = low(w);
    if (/^\d+$/.test(s)) return Math.max(0, +s);
    if (s === 'x') return 1;
    return NUM[s] || 1;
  };
  const cap = s => String(s || '').replace(/^\s*([a-z])/, (m, c) => c.toUpperCase());

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rb.blight': 'Blight: {n} contador(es) -1/-1 en {c}.',
        'rb.blightNo': 'Blight: no hay criatura tuya para poner los contadores.',
        'rb.blightFoe': 'Blight del rival: {n} contador(es) -1/-1 en {c}.'
      });
      Object.assign(I18N.en, {
        'rb.blight': 'Blight: {n} -1/-1 counter(s) on {c}.',
        'rb.blightNo': 'Blight: you have no creature for the counters.',
        'rb.blightFoe': 'Foe blights: {n} -1/-1 counter(s) on {c}.'
      });
      Object.assign(I18N.fr, {
        'rb.blight': 'Fléau : {n} marqueur(s) -1/-1 sur {c}.',
        'rb.blightNo': 'Fléau : aucune créature à vous pour les marqueurs.',
        'rb.blightFoe': 'Fléau de l’adversaire : {n} marqueur(s) -1/-1 sur {c}.'
      });
    }
  } catch (e) {}

  /* ============================================================
     LECTURA Y APLICACIÓN (funciones puras salvo `doBlight`)
     ============================================================ */
  const isCrea = x => (typeof isCreature === 'function'
    ? isCreature(x)
    : /creature/i.test(String((x && x.card && x.card.type) || '')));

  function touOf(x) {
    if (typeof thOf === 'function') { try { return thOf(x); } catch (e) {} }
    return (Number(x && x.tou) || 0) + (Number(x && x.ctr) || 0) - (Number(x && x.mctr) || 0);
  }
  function greatestToughness(P) {
    const pool = (P && P.bf ? P.bf : []).filter(isCrea);
    let max = 0;
    pool.forEach(p => { const t = touOf(p); if (t > max) max = t; });
    return Math.max(1, max);
  }
  function valOfX(x) {
    if (typeof valOf === 'function') { try { return valOf(x); } catch (e) {} }
    return Number((x && x.card && x.card.cmc) || 0);
  }

  /* «blight 2» → 2; «blight X» → 1; sin blight → 0 */
  function blightAmount(text) {
    const m = String(text || '').match(/\bblights? (\d+|x)\b/i);
    return m ? num(m[1]) : 0;
  }

  /* quita los recordatorios entre paréntesis del blight */
  function removeReminders(text) {
    return String(text || '')
      .replace(/\(\s*to blight[^)]*\)\.?/gi, ' ')
      .replace(/\(\s*you may put[^)]*\)\.?/gi, ' ')
      .replace(/\(\s*they each put[^)]*\)\.?/gi, ' ')
      .replace(/\(\s*put (?:\d+|x|a|an|one|two|three|four|five) -1\/-1[^)]*\)\.?/gi, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  /* la mejor criatura para recibir N contadores -1/-1 */
  function pickBlight(pool, n) {
    const list = (pool || []).slice();
    if (!list.length) return null;
    const live = list.filter(x => touOf(x) > n);
    if (live.length) return live.sort((a, b) => valOfX(a) - valOfX(b))[0];
    return list.sort((a, b) => touOf(b) - touOf(a))[0] || null;
  }

  function putCtr(x, n) {
    if (typeof addCtr === 'function') { addCtr(x, -Math.abs(n)); return; }
    x.mctr = (x.mctr || 0) + Math.abs(n);
  }

  /* pone los contadores en una criatura de P. Devuelve true si pudo. */
  function doBlight(P, n) {
    if (!P) return false;
    const k = Math.max(1, Math.min(8, n | 0));
    const pool = (P.bf || []).filter(isCrea);
    if (!pool.length) {
      log(T('rb.blightNo'), who(P));
      return false;
    }
    const victim = pickBlight(pool, k);
    if (!victim) return false;
    putCtr(victim, k);
    log(T('rb.blight', { n: k, c: nameOf(victim) }), who(P));
    try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
    try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
    return true;
  }

  /* «A. If this spell's additional cost was paid, B instead.» →
     «B.» (Burning Curiosity); «… deals 2 … It deals 4 … instead» →
     «… deals 4 …» (Cinder Strike). Devuelve null si no encaja. */
  function paidInstead(text) {
    const t = String(text || '');
    let m = t.match(/([^.]*)\.\s*it deals (\d+) damage to that creature instead if this spell'?s additional cost was paid\./i);
    if (m) {
      const before = t.slice(0, t.indexOf(m[0]));
      const head = m[1].replace(/deals \d+ damage/i, 'deals ' + m[2] + ' damage');
      return (before + head + '.' + t.slice(t.indexOf(m[0]) + m[0].length)).replace(/\s{2,}/g, ' ').trim();
    }
    m = t.match(/([^.]*)\.\s*if this spell'?s additional cost was paid,\s*([^.]+?) instead\./i);
    if (m) {
      const before = t.slice(0, t.indexOf(m[0])).trim();
      const after = t.slice(t.indexOf(m[0]) + m[0].length).trim();
      const eff = cap(m[2].replace(/^\s*(?:it\s+)?/, ''));
      return [before, eff + '.', after].filter(Boolean).join(' ').replace(/\s{2,}/g, ' ').trim();
    }
    return null;
  }

  /* ============================================================
     TEXTO DE LA CARTA
     ============================================================ */
  function handleText(P, oracle) {
    const text0 = String(oracle || '');
    if (!/\bblights?\b/i.test(text0)) return text0;
    let text = text0;
    const foe = P === G.you ? G.ai : G.you;

    /* 1 · habilidades activadas «{T}, Blight 1: efecto»: se quita el
           coste y se deja el efecto (el coste no se cobra). */
    text = text.split('\n').map(line => {
      const m = line.match(/^([^:]{1,140}):\s*(.+)$/);
      if (!m || !/\bblight/i.test(m[1])) return line;
      if (/^(?:when|whenever|at |if |enchant|equip|ward|flash)/i.test(m[1].trim())) return line;
      return m[2];
    }).join('\n');

    /* 2 · recordatorios */
    text = removeReminders(text);

    /* 3 · el rival blightea («each opponent blights 1») */
    text = text.replace(/(?:target|each|an|that) opponents? blights? (\d+|x)\b[^.]*\.?/gi, (all, n) => {
      doBlightFoe(foe, num(n));
      return ' ';
    });

    /* 4 · «you may blight N. If you don't, X» (Gutsplitter Gang) */
    text = text.replace(/you may blight (\d+|x)[^.]*\.\s*if you don'?t,\s*([^.]*)\./gi, (all, n, rest) => {
      return doBlight(P, num(n)) ? ' ' : cap(rest) + '.';
    });

    /* 5 · «you may pay {2}. If you don't, blight 2» (Chaos Spewer) */
    text = text.replace(/you may pay (\{[^}]+\})\.\s*if you don'?t,\s*blight (\d+|x)[^.]*\./gi, (all, c, n) => {
      doBlight(P, num(n));
      return ' ';
    });

    /* 6 · «you may blight N. If you do, X» / «When you do, X» */
    text = text.replace(/you may blight (\d+|x)[^.]*\.\s*(?:if|when) you do,\s*([^.]*)\./gi, (all, n, eff) => {
      return doBlight(P, num(n)) ? cap(eff.trim()) + '.' : ' ';
    });

    /* 7 · coste adicional «blight N» o «blight N or pay {M}» */
    const costRx = /as an additional cost to (?:cast|activate) [^.]*?blight (\d+|x)(?:\s*or pay \{[^}]+\})?[^.]*\.\s*/i;
    const cm = text.match(costRx);
    let paid = null;
    if (cm) {
      const token = String(cm[1] || '').toLowerCase();
      const isX = token === 'x';
      const amount = isX ? greatestToughness(P) : num(cm[1]);
      paid = doBlight(P, amount);
      text = text.replace(costRx, ' ');
      text = text.replace(/x can'?t be greater than the greatest toughness among creatures you control\.?/i, ' ');
      /* Soul Immolation y similares: el coste es blight X, y la recompensa
         también usa X. Se cobra el número real de contadores y se resuelve
         el daño con ese mismo número. */
      if (isX) {
        const dmg = amount;
        const foe = (P === G.you) ? G.ai : G.you;
        if (foe) {
          foe.life = (foe.life || 0) - dmg;
          (foe.bf || []).forEach(p => {
            if (p && p.card && /creature/i.test(String(p.card.type || ''))) p.dmg = (p.dmg || 0) + dmg;
          });
        }
        try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
        try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
        log('Soul Immolation', who(P));
        text = text.replace(/soul immolation deals x damage to each opponent and each creature they control\.?/gi, ' ');
      }
    }

    /* 8 · «If this spell's additional cost was paid» */
    if (cm) {
      if (paid) {
        const pyrrhic = text.match(/choose one\.\s*if this spell'?s additional cost was paid,\s*choose both instead\./i);
        if (pyrrhic) text = text.replace(pyrrhic[0], 'Choose two.');
        else {
          const alt = paidInstead(text);
          if (alt) text = alt;
          else text = text.replace(/if this spell'?s additional cost was paid,\s*/gi, '');
        }
      } else {
        text = text.replace(/\.?\s*choose one\.\s*if this spell'?s additional cost was paid,\s*choose both instead\./i, 'Choose one.');
        text = text.replace(/\.?\s*it deals \d+ damage to that creature instead if this spell'?s additional cost was paid\./i, '.');
        text = text.replace(/\.?\s*if this spell'?s additional cost was paid,[^.]*\./i, '.');
      }
    }

    /* 9 · «Then if it isn't your main phase, blight 2» (Dose of Dawnglow) */
    text = text.replace(/then if [^.]*?,\s*blight (\d+|x)[^.]*\.?/gi, (all, n) => {
      doBlight(P, num(n));
      return '';
    });

    /* 10 · cualquier blight que quede: es obligatorio */
    text = text.replace(/\bblights? (\d+|x)\b[^.]*\.?/gi, (all, n) => {
      doBlight(P, num(n));
      return ' ';
    });

    return text.replace(/\s{2,}/g, ' ').replace(/(?:^|\s)\.(?=\s|$)/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  function doBlightFoe(foe, n) {
    if (!foe) return false;
    const k = Math.max(1, Math.min(8, n | 0));
    const pool = (foe.bf || []).filter(isCrea);
    if (!pool.length) return false;
    const victim = pickBlight(pool, k);
    if (!victim) return false;
    putCtr(victim, k);
    log(T('rb.blightFoe', { n: k, c: nameOf(victim) }), who(foe));
    try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
    try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
    return true;
  }

  /* El coste «{T}, Blight 1:» de una habilidad activada se cobra al activarla:
     el motor llama a los ganchos de `window.ABILITY_HOOKS` antes de pagar el
     maná. Si no hay criatura que reciba los contadores, la habilidad no se
     activa (devolver false). */
  if (typeof window !== 'undefined') {
    (window.ABILITY_HOOKS = window.ABILITY_HOOKS || []).push((P, perm, a) => {
      if (!P || !a) return;
      const m = String(a.cost || '').match(/\bblights? (\d+|x)\b/i);
      if (!m) return;
      return doBlight(P, num(m[1]));
    });
  }

  /* ============================================================
     GANCHO: cada hechizo o disparo con blight en el texto
     ============================================================ */
  const aplBase = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    if (!P || !card) return aplBase.apply(this, arguments);
    let oracle = '';
    /* El texto que se va a aplicar es card.oracle: los disparos pasan la frase
       recortada con el texto completo todavía en card.en. Si aquí se lee enText(card)
       (card.en primero), el disparo de muerte de Boggart Mischief volvía a ejecutar su
       «blight 1; create two Goblin tokens» y cada Goblin muerto disparaba otra vez el
       bucle (miles de fichas). Solo se usa enText si la carta no trae oracle. */
    try { oracle = String(card.oracle || '') || enText(card); } catch (e) { oracle = ''; }
    if (!/\bblights?\b/i.test(oracle)) return aplBase.apply(this, arguments);
    let next;
    try { next = handleText(P, oracle); } catch (e) { next = oracle; }
    if (next === oracle) return aplBase.apply(this, arguments);
    return aplBase.call(this, P, Object.assign({}, card, { oracle: next }), srcName, quiet, arguments[4]);
  };

  /* ---------- API para el banco de pruebas ---------- */
  window.BLIGHT = {
    version: VERSION,
    num, blightAmount, removeReminders, pickBlight, doBlight, doBlightFoe,
    paidInstead, handleText, touOf, valOfX
  };
})();
