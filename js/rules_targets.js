/* ============================================================
   rules-targets 1 · selectores múltiples de objetivo
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-sets 3`.

   El motor pedía UN objetivo por hechizo o habilidad. Esta capa
   lee los textos que piden dos o más («two target creatures»,
   «each of up to two target creatures», «any number of target
   creatures», «target creature and target artifact») y pide cada
   objetivo con el mismo selector de la capa de reglas
   (`window.RULES.picker`). Después resuelve el efecto una vez por
   objetivo elegido, con `G._manualTarget` puesto, que es lo que
   leen los manejadores de daño, de bonos, de sacrificio y de
   cementerio.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - «Divided as you choose» (daño repartido) no se reparte: se
       deja al motor de un objetivo.
     - Un objetivo que es un jugador sigue su propia vía.
     - «Any number of» deja elegir hasta el número de huecos
       razonable (el total de permanentes válidos), con un botón
       para terminar antes.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-targets 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const one = x => (x === G.you ? G.ai : G.you);

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rt.pick': 'Elegir objetivo',
        'rt.sub': '{c} · objetivo {n}',
        'rt.done': 'Listo, sin más objetivos'
      });
      Object.assign(I18N.en, {
        'rt.pick': 'Choose a target',
        'rt.sub': '{c} · target {n}',
        'rt.done': 'Done, no more targets'
      });
      Object.assign(I18N.fr, {
        'rt.pick': 'Choisir une cible',
        'rt.sub': '{c} · cible {n}',
        'rt.done': 'Terminé, plus de cibles'
      });
    }
  } catch (e) {}

  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const numOf = w => {
    const s = low(w);
    if (/^\d+$/.test(s)) return Number(s);
    return NUM[s] == null ? null : NUM[s];
  };

  /* cláusulas: cada frase del texto, sin el punto */
  function sentences(oracle) {
    return String(oracle || '').split(/[.\n]/).map(s => s.trim()).filter(Boolean);
  }

  /* «target creature and target artifact» son dos huecos: se corta por «and» */
  function splitParts(sentence) {
    const parts = sentence.split(/\band\b/i);
    if (parts.length < 2) return [sentence];
    const out = [];
    parts.forEach(p => {
      if (/\btarget\b/i.test(p)) out.push(p.trim());
      else if (out.length) out[out.length - 1] += ' and ' + p.trim();
    });
    if (!out.length) return [sentence];
    /* el verbo puede ir solo en la primera parte («destroy target creature and
       target artifact»): se copia delante de las demás */
    const head = (out[0].match(/^(.*?)\btarget\b/i) || [])[1] || '';
    for (let i = 1; i < out.length; i++) {
      if (!EFFECT_OK.test(out[i])) out[i] = (head + out[i]).trim();
    }
    return out;
  }

  const KINDS = ['creature', 'artifact', 'enchantment', 'planeswalker', 'land', 'permanent'];
  function kindsOf(part) {
    const k = [];
    KINDS.forEach(w => { if (new RegExp('\\b' + w + 's?\\b').test(part)) k.push(w); });
    return k;
  }

  /* el efecto de la cláusula tiene que ser uno que valga por objetivo */
  const EFFECT_OK = /\bdeals? \d+ damage|gets? \+\d+\/\+\d+|destroy|exile|tap|untap|sacrifices?|put (?:a|an|one|two|three|\d+) [^.]*counter|fights?/i;

  /* un texto de un solo objetivo: fuera «each of», «up to two», «any number of» */
  function singleText(part) {
    let t = String(part)
      .replace(/\beach of\s+/gi, '')
      .replace(/\bany number of\s+/gi, '')
      .replace(/\bup to\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+/gi, '')
      .replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?=(?:other\s+)?target)/gi, '');
    t = t.replace(/\btarget ([a-z]+?)s\b/gi, 'target $1');
    return t.trim();
  }

  /* un hueco de objetivo; null si el texto no se entiende o no vale aquí */
  function slotOf(part) {
    const s = String(part || '');
    if (!/\btarget\b/i.test(s)) return null;
    if (/\bdivided as you choose\b/i.test(s)) return null;
    if (/\b(?:target|any target)\s+(?:player|opponent|player or planeswalker)\b/i.test(s)) return null;
    const kinds = kindsOf(s);
    if (!kinds.length) return null;
    const side = /\byou control\b/i.test(s) ? 'you' : /\bopponent controls\b/i.test(s) ? 'foe' : null;
    const nWords = (s.match(/\btarget\b/gi) || []).length;
    const anyNum = /\bany number of\b/i.test(s);
    const upTo = /\bup to\b/i.test(s);
    let max = nWords > 1 ? nWords : 1;
    const md = s.match(/\b(?:up to\s+)?(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:other\s+)?target/i);
    if (md) {
      const n = numOf(md[1]);
      if (n) max = n;
    }
    if (anyNum) max = 0;                       /* 0 = sin tope: lo pone la mesa */
    const text = singleText(s);
    if (!EFFECT_OK.test(text)) return null;
    return { max, min: upTo || anyNum ? 0 : max, kinds, side, text };
  }

  /* info completa del texto; null si no pide dos o más objetivos */
  function multiInfo(oracle) {
    const text = String(oracle || '');
    const slots = [];
    const extras = [];
    sentences(text).forEach(sen => {
      if (!/\btarget\b/i.test(sen)) { extras.push(sen); return; }
      splitParts(sen).forEach(part => { slots.push(slotOf(part)); });
    });
    if (!slots.length) return null;
    if (slots.some(s => !s)) return null;
    const max = slots.reduce((a, s) => a + (s.max || 0), 0);
    const min = slots.reduce((a, s) => a + (s.min || 0), 0);
    if (max < 2) return null;
    return { slots, max, min, extras };
  }

  /* ¿el hueco vale para esta permanente? */
  function kindsOfPerm(x) {
    const ty = low((x && x.card && (x.card.type || x.card.type_line)) || '');
    const k = ['permanent'];
    KINDS.slice(0, 5).forEach(w => { if (new RegExp('\\b' + w).test(ty)) k.push(w); });
    return k;
  }

  function poolFor(P, slot) {
    const foe = P === G.you ? G.ai : G.you;
    const mine = (P && P.bf) || [];
    const theirs = (foe && foe.bf) || [];
    const lists = slot.side === 'you' ? [mine] : slot.side === 'foe' ? [theirs] : [theirs, mine];
    const out = [];
    lists.forEach(list => list.forEach(x => {
      const k = kindsOfPerm(x);
      if (slot.kinds.some(w => k.indexOf(w) >= 0) && out.indexOf(x) < 0) out.push(x);
    }));
    return out;
  }

  /* todos los huecos, también los de un solo objetivo */
  function allSlots(oracle) {
    const slots = [];
    sentences(oracle).forEach(sen => {
      if (!/\btarget\b/i.test(sen)) return;
      splitParts(sen).forEach(part => slots.push(slotOf(part)));
    });
    return slots.filter(Boolean);
  }

  /* el selector tiene que saltar cuando hay de dónde elegir, sea un hechizo o
     la habilidad activada de un permanente */
  function pickerNeeded(P, oracle) {
    const slots = allSlots(oracle);
    if (!slots.length) return false;
    return slots.some(sl => poolFor(P, sl).length >= 2);
  }

  function tagOf(x) {
    const ty = low((x && x.card && x.card.type) || '');
    if (/creature/.test(ty)) return 'creature';
    if (/artifact/.test(ty)) return 'artifact';
    if (/enchantment/.test(ty)) return 'enchantment';
    if (/planeswalker/.test(ty)) return 'planeswalker';
    if (/land/.test(ty)) return 'land';
    return 'other';
  }

  function chooser() {
    try { if (typeof picker === 'function') return picker; } catch (e) {}
    try { if (window.RULES && typeof window.RULES.picker === 'function') return window.RULES.picker; } catch (e) {}
    return null;
  }

  /* ---------- pedir los objetivos y resolver ---------- */
  function startMulti(P, card, srcName, info, callBase) {
    const pick = chooser();
    if (!pick) return false;
    const queue = [];
    info.slots.forEach(sl => {
      const n = sl.max || Math.max(sl.min, poolFor(P, sl).length);
      for (let i = 0; i < n; i++) queue.push(sl);
    });
    if (!queue.length) return false;
    if (!queue.some(sl => poolFor(P, sl).length >= 2)) return false;

    const picked = [];
    G._multiBusy = true;
    G._multiAt = Date.now();

    const finish = () => {
      G._multiBusy = false;
      G._multiAt = 0;
      const prev = G._manualTarget;
      /* lo que no apunta a nada se resuelve una sola vez */
      info.extras.forEach(s => {
        try { callBase(P, Object.assign({}, card, { oracle: s + '.' }), srcName, true); } catch (e) {}
      });
      picked.forEach(pk => {
        G._manualTarget = pk.perm;
        try { callBase(P, Object.assign({}, card, { oracle: pk.slot.text }), srcName, true); } catch (e) {}
      });
      G._manualTarget = prev || null;
      try { checkDeaths(); } catch (e) {}
      try { renderBoard(); } catch (e) {}
      return true;
    };

    const ask = k => {
      if (k >= queue.length) return finish();
      const sl = queue[k];
      const used = picked.map(pk => pk.perm);
      const pool = poolFor(P, sl).filter(x => used.indexOf(x) < 0);
      if (!pool.length) return ask(k + 1);
      const canStop = picked.length >= Math.max(1, info.min);
      if (!canStop && pool.length === 1) { picked.push({ perm: pool[0], slot: sl }); return ask(k + 1); }
      const opts = pool.map(x => ({
        label: /creature/.test(low((x.card && x.card.type) || '')) && typeof pwOf === 'function'
          ? `${nameOf(x)} · ${pwOf(x)}/${thOf(x)}`
          : `${nameOf(x)} · ${String((x.card && x.card.type) || '').split('—')[0].trim()}`,
        tip: nameOf(x),
        img: typeof cardImg === 'function' ? cardImg(x.card) : '',
        tag: tagOf(x),
        side: ((P && P.bf) || []).indexOf(x) >= 0 ? 'mine' : 'theirs'
      }));
      if (canStop) opts.unshift({ label: T('rt.done') });
      pick(T('rt.pick'), T('rt.sub', { c: srcName || '', n: Math.min(picked.length + 1, queue.length) }), opts, i => {
        if (canStop && i === 0) return finish();
        const j = canStop ? i - 1 : i;
        const perm = pool[j];
        if (!perm) return finish();
        picked.push({ perm, slot: sl });
        ask(k + 1);
      });
      return undefined;
    };

    ask(0);
    return true;
  }

  /* ---------- envoltorio de applySpell ---------- */
  const baseApply = applySpell;
  applySpell = function rulesTargetSpell(P, card, srcName, quiet) {
    try {
      /* si el jugador cerró el panel sin elegir, el sello caduca y no bloquea */
      if (G._multiBusy && G._multiAt && Date.now() - G._multiAt > 120000) { G._multiBusy = false; G._multiAt = 0; }
      if (P && card && card.oracle && !quiet && P === G.you && !G._multiBusy && !G._manualTarget) {
        const auto = typeof autoPilot === 'function' ? autoPilot() : false;
        if (!auto) {
          const info = multiInfo(card.oracle);
          if (info) {
            const self = this;
            const started = startMulti(P, card, srcName, info, function (p, c, n, q) {
              return baseApply.call(self, p, c, n, q);
            });
            if (started) return true;
          }
        }
      }
    } catch (e) {}
    return baseApply.apply(this, arguments);
  };

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_TARGETS = {
    version: VERSION,
    sentences, splitParts, singleText, slotOf, allSlots, multiInfo, poolFor, pickerNeeded
  };
})();
