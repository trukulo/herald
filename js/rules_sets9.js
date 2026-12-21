/* ============================================================
   rules-sets 9 · «exile the top N cards, you may play them»
   ------------------------------------------------------------
   Capa autocontenida, cargada después de `rules-sets 8`.

   - Un hechizo con «Exile the top two cards of your library.
     Until the end of your next turn, you may play those cards»
     manda las cartas al destierro y las marca como jugables hasta
     la duración que diga el texto (este turno o tu próximo turno).
   - El botón «▶» de la pila del destierro las juega pagando su
     coste normal (también tierras). Al acabar la duración, la marca
     se va y las cartas siguen en el destierro.
   - La mazmorra de Mad Mage («exile the top two and you may play
     them») usa esta capa en vez de mandarlas a la mano.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Las cartas marcadas solo se juegan en tu propio turno, y las
       que no son instantáneas solo en tu fase principal.
     - La IA juega sus cartas marcadas al final de `aiCast`, sin
       elegir la mejor: la más barata que pueda pagar.
     - «Until the end of your next turn» se cuenta como dos turnos
       más; en partidas de más de dos jugadores es una aproximación.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 9';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = c => String((c && (c.oracle || c.en || c.text)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const refresh = () => { try { renderBoard(); } catch (e) {} };
  const stripReminders = s => String(s || '').replace(/\([^)]*\)/g, ' ');

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs9.exile': '{p} exilia {n} carta(s) de su biblioteca: puede jugarlas {when}.',
        'rs9.thisTurn': 'este turno',
        'rs9.nextTurn': 'hasta el final de su próximo turno',
        'rs9.playBtn': 'Jugar',
        'rs9.playTitle': 'Jugar desde el exilio · {when}',
        'rs9.cast': '{c} se juega desde el exilio.',
        'rs9.gone': 'La ventana de {c} terminó: sigue en el exilio.',
        'rs9.ai': 'La IA juega {c} desde el exilio.',
        'rs9.you': 'Tú',
        'rs9.them': 'El rival'
      });
      Object.assign(I18N.en, {
        'rs9.exile': '{p} exiles {n} card(s) from their library: they may play them {when}.',
        'rs9.thisTurn': 'this turn',
        'rs9.nextTurn': 'until the end of their next turn',
        'rs9.playBtn': 'Play',
        'rs9.playTitle': 'Play from exile · {when}',
        'rs9.cast': '{c} is played from exile.',
        'rs9.gone': 'The window for {c} closed: it stays in exile.',
        'rs9.ai': 'The AI plays {c} from exile.',
        'rs9.you': 'You',
        'rs9.them': 'The opponent'
      });
      Object.assign(I18N.fr, {
        'rs9.exile': '{p} exile {n} carte(s) de sa bibliothèque : il peut les jouer {when}.',
        'rs9.thisTurn': 'ce tour-ci',
        'rs9.nextTurn': 'jusqu’à la fin de son prochain tour',
        'rs9.playBtn': 'Jouer',
        'rs9.playTitle': 'Jouer depuis l’exil · {when}',
        'rs9.cast': '{c} est jouée depuis l’exil.',
        'rs9.gone': 'La fenêtre de {c} est finie : elle reste en exil.',
        'rs9.ai': 'L’IA joue {c} depuis l’exil.',
        'rs9.you': 'Vous',
        'rs9.them': 'L’adversaire'
      });
    }
  } catch (e) {}

  const POS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const numOf = w => {
    const s = low(w);
    if (/^\d+$/.test(s)) return Number(s);
    return POS[s] == null ? null : POS[s];
  };

  /* ============================================================
     1 · LEER EL TEXTO DE LA CARTA
     ============================================================ */
  function impulseInfo(card) {
    const flat = stripReminders(txtOf(card)).replace(/\s+/g, ' ');
    const m = flat.match(/exile the top (?:(one|two|three|four|five|six|seven|eight|nine|ten|\d+) )?cards? of your library/i);
    if (!m) return null;
    const n = m[1] ? numOf(m[1]) : 1;
    if (!n) return null;
    const tail = flat.slice(m.index + m[0].length, m.index + m[0].length + 240);
    if (!/you may (?:play|cast)/i.test(tail)) return null;
    const next = /(?:end of (?:your|their) next turn|until your next turn|through your next turn)/i.test(tail);
    return { n, next };
  }

  /* ============================================================
     2 · EXILIAR Y MARCAR
     ============================================================ */
  function impulseList(P) {
    if (!P) return [];
    if (!Array.isArray(P._impulse)) P._impulse = [];
    return P._impulse;
  }

  const untilOf = next => (G.turnNo || 0) + (next ? 2 : 0);

  /* manda las N de arriba al destierro y las marca */
  function exileTop(P, n, next) {
    if (!P || !G || G.over) return [];
    const count = Math.min(Math.max(0, Number(n) || 0), (P.lib || []).length);
    const got = [];
    P.exile = P.exile || [];
    for (let i = 0; i < count; i++) {
      const nm = P.lib.shift();
      if (nm == null) continue;
      P.exile.push(nm);
      got.push(nm);
      impulseList(P).push({ name: low(nm), raw: nm, until: untilOf(next), turn: G.turnNo || 0, next: !!next });
    }
    if (got.length) {
      const said = T('rs9.exile', {
        p: P === G.you ? T('rs9.you') : T('rs9.them'),
        n: got.length,
        when: next ? T('rs9.nextTurn') : T('rs9.thisTurn')
      });
      log(said, who(P));
      if (P === G.you && typeof toast === 'function') { try { toast(said); } catch (e) {} }
      refresh();
    }
    return got;
  }

  /* la marca sigue viva mientras no acabe su turno */
  const alive = (P, e) => !!(P && e && (G.turnNo || 0) <= (e.until == null ? -1 : e.until));

  function entryOf(P, name) {
    return impulseList(P).find(x => x.name === low(name)) || null;
  }

  function cardOf(name) {
    try { return typeof cardOfSafe === 'function' ? cardOfSafe(name) : null; } catch (e) { return null; }
  }

  const isInstant = c => /instant/i.test(String((c && c.type) || '')) || !!(c && c.flash);

  /* ¿se puede jugar ahora? tu turno y, si no es instantánea, fase principal */
  function canPlay(P, name) {
    if (!P || !G || G.over) return false;
    const e = entryOf(P, name);
    if (!e || !alive(P, e)) return false;
    const mine = P === G.you ? G.turn === 'you' : G.turn === 'ai';
    if (!mine) return false;
    const c = cardOf(name);
    if (c && isInstant(c)) return true;
    return G.phase === 'main1' || G.phase === 'main2';
  }

  /* ============================================================
     3 · JUGAR DESDE EL EXILIO
     ============================================================ */
  function impulseCast(P, name) {
    if (!P || !G || G.over) return false;
    if (!canPlay(P, name)) return false;
    const list = impulseList(P);
    const i = list.findIndex(x => x.name === low(name));
    if (i < 0) return false;
    const ei = (P.exile || []).findIndex(nm => low(nm) === low(name));
    if (ei < 0) return false;
    if (typeof playFromHand !== 'function') return false;

    P.exile.splice(ei, 1);
    P.hand = P.hand || [];
    P.hand.push(name);
    const idx = P.hand.length - 1;
    let ok = false;
    try { ok = playFromHand(P, idx); } catch (e) { ok = false; }
    if (!ok) {
      /* no se pudo jugar: la carta vuelve al destierro con su marca */
      const hi = P.hand.lastIndexOf(name);
      if (hi >= 0) P.hand.splice(hi, 1);
      P.exile.push(name);
      return false;
    }
    list.splice(i, 1);
    log(T('rs9.cast', { c: name }), who(P));
    refresh();
    return true;
  }

  /* quita las marcas caducadas y las de cartas que ya no están en el destierro ni en la mano */
  function sweep(P) {
    if (!P) return 0;
    const list = impulseList(P);
    let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      const inExile = (P.exile || []).some(nm => low(nm) === e.name);
      const inHand = (P.hand || []).some(nm => low(nm) === e.name);
      /* al cerrar el turno, una marca «este turno» ya no vale */
      if (!alive(P, e) || (e.until || 0) <= (G.turnNo || 0) || (!inExile && !inHand)) {
        /* una carta sin jugar sigue en el destierro; solo se va la marca */
        list.splice(i, 1);
        n++;
      }
    }
    return n;
  }

  /* el final de turno llega por la cadena de `rules_turnhook` */
  if (Array.isArray(window.END_TURN_HOOKS)) {
    window.END_TURN_HOOKS.push(P => { try { if (sweep(P) && P === G.you) refresh(); } catch (e) {} });
  }

  /* ============================================================
     4 · ENGANCHE AL TEXTO DE LA CARTA
     ============================================================ */
  if (typeof applySpell === 'function') {
    const spell9Base = applySpell;
    applySpell = function (P, card) {
      const r = spell9Base.apply(this, arguments);
      try {
        if (P && card) {
          const info = impulseInfo(card);
          if (info) exileTop(P, info.n, info.next);
        }
      } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     5 · LA IA
     ============================================================ */
  function bestImpulse(P) {
    if (!P) return null;
    const list = impulseList(P).filter(e => alive(P, e));
    if (!list.length) return null;
    const priced = list.map(e => {
      const c = cardOf(e.raw || e.name);
      let cost = null;
      try { cost = typeof costOf === 'function' ? costOf(c) : null; } catch (e2) { cost = null; }
      let ok = false;
      try { ok = typeof canPay === 'function' ? canPay(P, cost || {}, 0) : true; } catch (e2) { ok = false; }
      return { e, c, cost, ok };
    }).filter(x => x.c && x.ok && !(x.c.land && P.landPlayed));
    if (!priced.length) return null;
    priced.sort((a, b) => ((a.c.cmc || 0) - (b.c.cmc || 0)));
    return priced[0].e.raw || priced[0].e.name;
  }

  function aiImpulse(P) {
    let n = 0;
    for (let i = 0; i < 3; i++) {
      const nm = bestImpulse(P);
      if (!nm) break;
      const shown = cardOf(nm);
      if (!impulseCast(P, shown ? shown.name || nm : nm)) break;
      log(T('rs9.ai', { c: (shown && shown.name) || nm }), 'ai');
      n++;
    }
    return n;
  }

  if (typeof aiCast === 'function') {
    const ai9Base = aiCast;
    try { window.__aiExtra = Object.assign(window.__aiExtra || {}, { impulse: aiImpulse }); } catch (e) {}
    aiCast = function (P) {
      const r = ai9Base.apply(this, arguments);
      const run = () => { try { if (P && P === G.ai) aiImpulse(P); } catch (e) {} };
      if (r && typeof r.then === 'function') return r.then(v => { run(); return v; });
      run();
      return r;
    };
  }

  /* ============================================================
     6 · BOTÓN EN LA PILA DEL DESTIERRO
     ============================================================ */
  function badge(cls, text, title, onClick) {
    const b = document.createElement('button');
    b.className = cls; b.type = 'button'; b.textContent = text; b.title = title;
    b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); onClick(); };
    return b;
  }

  if (typeof showPile === 'function') {
    const pile9Base = showPile;
    showPile = function (title, names, owner) {
      const r = pile9Base.apply(this, arguments);
      try {
        if (!G.you || !names || names !== G.you.exile) return r;
        if (typeof document === 'undefined') return r;
        const box = document.getElementById('jPileView');
        if (!box) return r;
        const when = e => e && e.next ? T('rs9.nextTurn') : T('rs9.thisTurn');
        box.querySelectorAll('.bcard[data-nm]').forEach(el => {
          const nm = el.dataset.nm;
          const e = nm ? entryOf(G.you, nm) : null;
          const old = el.querySelector('.rs9-play');
          if (!e || !alive(G.you, e)) { if (old) old.remove(); return; }
          if (!canPlay(G.you, nm)) { if (old) old.remove(); return; }
          if (old) return;
          const b = badge('rs9-play', '▶', T('rs9.playTitle', { when: when(e) }), () => {
            box.classList.remove('on');
            impulseCast(G.you, nm);
          });
          el.appendChild(b);
        });
      } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_SETS9 = {
    version: VERSION,
    impulseInfo, exileTop, impulseList, entryOf, canPlay, alive,
    impulseCast, sweep, bestImpulse, aiImpulse,
    applySpellWrapped: applySpell, aiCastWrapped: typeof aiCast === 'function' ? aiCast : null
  };
})();
