/* ============================================================
   rules-banish · «exile … until this leaves the battlefield»
   ------------------------------------------------------------
   Cartas tipo Oblivion Ring, Banishing Light, Journey to
   Nowhere, Cast Out, Prayer of Binding (Plegaria vinculante),
   Fairgrounds Warden o Portable Hole.

   El motor ya destierra permanentes para siempre, pero no:
   - la redacción «exile up to one target nonland permanent an
     opponent controls until this enchantment leaves the
     battlefield» (`handleExile` no la reconoce, así que no hacía
     nada y la carta solo entraba al campo);
   - la vuelta al campo cuando la fuente deja el campo.

   Esta capa lee la frase de destierro del disparo de entrada,
   pregunta el objetivo con el selector de siempre, aparta la
   carta a `G._banished` y la devuelve al campo de su dueño
   cuando la fuente ya no está.

   Aproximaciones:
   - «up to one» no ofrece la opción de no elegir nada; con una
     sola carta legal se elige sola.
   - La vuelta se comprueba al repintar el tablero o al destruir
     un permanente, no en el mismo instante en que la fuente sale.
   - La carta vuelve como un permanente nuevo (sin daño, girada
     a desgirada), pero conserva contadores y bonos.
   - «You gain N life» de la misma habilidad disparada se aplica
     aquí, porque el motor solo ejecuta las frases con «enters».
   ============================================================ */
(function () {
  'use strict';
  const VERSION = 'rules-banish 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const WORD_N = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

  function textOf(card) {
    if (!card) return '';
    let t = '';
    try { t = (typeof enText === 'function' ? enText(card) : '') || ''; } catch (e) { t = ''; }
    if (!t) t = String(card.oracle || card.text || '');
    return String(t).replace(/\n/g, ' ');
  }

  function nameOf(c) { return (c && (c.name || c.n)) || ''; }

  function say(msg, P) {
    try {
      const tag = (G && P === G.you) ? 'you' : 'ai';
      if (typeof log === 'function') log(msg, tag);
    } catch (e) {}
  }

  function kindsOf(sentence) {
    const out = [];
    ['creature', 'artifact', 'enchantment', 'planeswalker', 'land', 'permanent'].forEach(k => {
      if (new RegExp('\\b' + k + 's?\\b').test(sentence)) out.push(k);
    });
    return out;
  }

  /* Lee la carta y devuelve el destierro temporal, o null. */
  function specOf(card) {
    const full = textOf(card);
    if (!/\bexile\b/i.test(full) || !/\b(?:target|each)\b/i.test(full)) return null;
    const sentence = full.split(/\.\s+/).map(s => s.trim())
      .find(s => /\bexile\b/i.test(s) && /\b(?:target|exile each)\b/i.test(s));
    if (!sentence) return null;
    if (!/leaves the battlefield/i.test(full)) return null;
    if (!/leaves the battlefield/i.test(sentence) && !/leaves the battlefield,\s*return/i.test(full)) return null;
    /* solo la descripción del objetivo: el resto de la frase nombra el propio
       encantamiento («this enchantment enters») y confundiría los tipos */
    const mass = /\bexile each\b/i.test(sentence) && !/\btarget\b/i.test(sentence.split(/\buntil\b/i)[0]);
    const desc = mass ? sentence.slice(low(sentence).indexOf('exile each') + 10).split(/\buntil\b/i)[0]
                      : sentence.slice(low(sentence).indexOf('target') + 6).split(/\buntil\b/i)[0];
    const spec = {
      sentence: sentence,
      another: /\b(?:another|other) target\b/i.test(sentence),
      mass: mass,
      tapped: /\btapped\b/i.test(desc),
      notSub: ((/\bnon-?([a-z]+)\b/ig.exec(desc) || [])[1] || '').toLowerCase(),
      upto: /exile up to (?:one|two|three|\d+)/i.test(sentence),
      kinds: kindsOf(desc),
      side: /\bopponents? control/i.test(desc) ? 'foe' : (/\byou control\b/i.test(desc) ? 'you' : null),
      nonland: /\bnonland\b/i.test(desc),
      maxCmc: null,
      gain: 0
    };
    const mc = /(?:mana value|converted mana cost)\s+(\d+)\s+or less/i.exec(desc);
    if (mc) spec.maxCmc = +mc[1];
    if (!spec.kinds.length) spec.kinds = ['permanent'];
    const g = /you gain (\d+|one|two|three|four|five|six|seven|eight|nine|ten) life/i.exec(full);
    if (g) spec.gain = /^\d+$/.test(g[1]) ? +g[1] : (WORD_N[low(g[1])] || 0);
    return spec;
  }

  function okKind(x, spec) {
    const ty = low(x && x.card && x.card.type);
    if (spec.nonland && /\bland\b/.test(ty)) return false;
    if (spec.maxCmc != null && (Number(x.card && x.card.cmc) || 0) > spec.maxCmc) return false;
    if (spec.tapped && !x.tapped) return false;
    if (spec.notSub && !/^(land|token|basic)$/.test(spec.notSub) && new RegExp('\\b' + spec.notSub + '\\b').test(ty)) return false;
    return spec.kinds.some(k => k === 'permanent' ? true : new RegExp('\\b' + k + '\\b').test(ty));
  }

  function poolOf(P, spec, src) {
    if (!P || !spec) return [];
    const foe = (G && P === G.you) ? G.ai : G.you;
    let list;
    if (spec.side === 'you') list = (P.bf || []).slice();
    else if (spec.side === 'foe') list = ((foe && foe.bf) || []).slice();
    else list = (P.bf || []).concat((foe && foe.bf) || []);
    return list.filter(x => x && x.card && !(spec.another && x === src) && okKind(x, spec));
  }

  function store() {
    if (!G) return [];
    if (!G._banished) G._banished = [];
    return G._banished;
  }

  function bestOf(pool) {
    return pool.slice().sort((a, b) => (Number(b.card && b.card.cmc) || 0) - (Number(a.card && a.card.cmc) || 0))[0] || null;
  }

  function take(P, perm, spec, tg) {
    if (!tg || !tg.card) return 0;
    const you = G && G.you, ai = G && G.ai;
    const owner = (you && (you.bf || []).indexOf(tg) >= 0) ? you : ai;
    if (!owner) return 0;
    owner.bf = (owner.bf || []).filter(x => x !== tg);
    (owner.bf || []).forEach(y => { if (y.equipTo === tg.id) y.equipTo = null; });
    store().push({ src: perm, owner: owner, perm: tg, name: nameOf(tg.card), by: P });
    if (!perm._banished) perm._banished = [];
    perm._banished.push(tg);
    say(nameOf(perm.card) + ': ' + nameOf(tg.card) + ' exiled until it leaves the battlefield.', P);
    if (spec && spec.gain && !perm._banishGain) {
      perm._banishGain = true;
      try { P.life += spec.gain; if (typeof checkLife === 'function') checkLife(); } catch (e) {}
    }
    try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
    return 1;
  }

  /* Destierra: `pick` (para el banco de pruebas) elige el índice del pool. */
  function apply(P, perm, pick) {
    if (!P || !perm || !perm.card) return 0;
    const spec = specOf(perm.card);
    if (!spec) return 0;
    perm._banishSpec = spec;
    const pool = poolOf(P, spec, perm);
    if (!pool.length) return 1;
    if (spec.mass) { pool.forEach(x => take(P, perm, spec, x)); return 1; }
    if (typeof pick === 'function') {
      let i = 0;
      try { i = +pick(pool); } catch (e) { i = 0; }
      return take(P, perm, spec, pool[i] || pool[0]);
    }
    const showPicker = (function () {
      try { if (typeof picker === 'function') return picker; } catch (e) {}
      try { if (window.RULES && typeof window.RULES.picker === 'function') return window.RULES.picker; } catch (e) {}
      return null;
    })();
    if (P === G.you && pool.length > 1 && showPicker) {
      const items = pool.map(x => ({
        label: nameOf(x.card) + ' · ' + String((x.card && x.card.type) || '').split('—')[0].trim(),
        tip: nameOf(x.card),
        img: (typeof cardImg === 'function' ? cardImg(x.card) : ''),
        side: (P.bf || []).indexOf(x) >= 0 ? 'mine' : 'theirs'
      }));
      try {
        showPicker('Elegir exiliado', nameOf(perm.card), items, i => {
          take(P, perm, spec, pool[i] || pool[0]);
          try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
        });
        return 1;
      } catch (e) {}
    }
    return take(P, perm, spec, bestOf(pool));
  }

  function onBoard(x) {
    if (!x || !G) return false;
    return !!((G.you && (G.you.bf || []).indexOf(x) >= 0) || (G.ai && (G.ai.bf || []).indexOf(x) >= 0));
  }

  /* Devuelve lo desterrado cuya fuente ya no está en el campo. */
  const stats = { flush: 0 };
  function flush() {
    stats.flush++;
    if (!G) return 0;
    const list = store();
    if (!list.length) return 0;
    if (G.over) { G._banished = []; return 0; }
    let back = 0;
    const keep = [];
    list.forEach(r => {
      if (!r || !r.perm) return;
      if (onBoard(r.src)) { keep.push(r); return; }
      const owner = r.owner || (G.you && G.you.bf ? G.you : G.ai);
      if (!owner) return;
      /* partida nueva: el registro es de otra mesa y se descarta */
      if (owner !== G.you && owner !== G.ai) return;
      if (onBoard(r.perm)) { back++; return; }   /* ya volvió por otra vía */
      r.perm.dmg = 0;
      r.perm.tapped = false;
      if (r.perm.card && /creature/i.test(String(r.perm.card.type || ''))) r.perm.summoning = true;
      if (!owner.bf) owner.bf = [];
      owner.bf.push(r.perm);
      say(nameOf(r.src && r.src.card) + ': ' + nameOf(r.perm.card) + ' returns to the battlefield.', owner);
      back++;
    });
    G._banished = keep;
    return back;
  }

  /* Resuelve el disparo de entrada de `perm` y devuelve la carta ya sin la frase de destierro. */
  function resolveEtb(P, perm) {
    const card = perm && perm.card; if (!card) return null;
    let spec = null; try { spec = specOf(card); } catch (e) { spec = null; }
    if (!spec) return null;
    const full = String(card.oracle || '');
    const kept = full.split(/\.\s+/).filter(s => !(/\bexile\b/i.test(s) && /\b(?:target|exile each)\b/i.test(s))).join('. ');
    let mine = 0; try { mine = apply(P, perm); } catch (e) { mine = 0; }
    return { full: full, kept: kept, mine: mine };
  }
  const BANISH = { version: VERSION, resolveEtb: resolveEtb, specOf: specOf, poolOf: poolOf, apply: apply, flush: flush, store: store, stats: stats };
  try { window.BANISH = BANISH; } catch (e) {}

  /* El disparo de entrada: se resuelve aquí y el motor no ve esa frase,
     para que no la destierre para siempre por su cuenta. */
  try {
    if (typeof applyTrigger === 'function' && !applyTrigger._banishHook) {
      const base = applyTrigger;
      applyTrigger = function rulesBanishTrigger(P, perm, kind) {
        let mine = 0;
        const card = perm && perm.card;
        if (kind === 'etb' && card) {
          let spec = null;
          try { spec = specOf(card); } catch (e) { spec = null; }
          if (spec) {
            const full = String(card.oracle || '');
            const kept = full.split(/\.\s+/)
              .filter(s => !(/\bexile\b/i.test(s) && /\b(?:target|exile each)\b/i.test(s)))
              .join('. ');
            card.oracle = kept;
            try { mine = apply(P, perm); } catch (e) { mine = 0; }
            finally { card.oracle = full; }
          }
        }
        const r = base.apply(this, arguments);
        try { flush(); } catch (e) {}
        return r || mine;
      };
      applyTrigger._banishHook = true;
    }
  } catch (e) {}

  /* La fuente deja el campo: se comprueba al repintar y al destruir.
     El envoltorio se vuelve a poner después de cargar la página porque otra
     capa del motor vuelve a envolver `renderBoard` al arrancar; si no, el
     nuestro quedaba dentro y podía no correr. */
  function hookRender() {
    try {
      const base = window.renderBoard;
      if (typeof base !== 'function' || base._banishHook) return;
      const wrap = function rulesBanishRender() {
        try { flush(); } catch (e) {}
        return base.apply(this, arguments);
      };
      wrap._banishHook = true;
      window.renderBoard = wrap;
      try { renderBoard = wrap; } catch (e) {}
    } catch (e) {}
  }
  function hookKill() {
    try {
      const base = window.killPermanent;
      if (typeof base !== 'function' || base._banishHook) return;
      const wrap = function rulesBanishKill(P, perm) {
        const r = base.apply(this, arguments);
        try { flush(); } catch (e) {}
        return r;
      };
      wrap._banishHook = true;
      window.killPermanent = wrap;
      try { killPermanent = wrap; } catch (e) {}
    } catch (e) {}
  }
  function hookAll() { hookRender(); hookKill(); }
  hookAll();
  try { setTimeout(hookAll, 0); setTimeout(hookAll, 1500); } catch (e) {}
})();
