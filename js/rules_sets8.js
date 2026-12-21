/* ============================================================
   rules-sets 8 · clases (Class) y niveles
   ------------------------------------------------------------
   Capa autocontenida, cargada al final:

     1. Una carta «Enchantment — Class» entra al nivel 1. Se lee
        su texto en tramos: el texto sin coste de nivel es el
        nivel 1, y cada línea «{coste}: Level N» (o «Level N —»)
        abre el tramo del nivel N.
     2. Subir de nivel es una acción a velocidad de conjuro: tu
        turno, fase principal, un nivel cada vez. Paga el coste
        del tramo siguiente.
     3. Solo vale el texto de los niveles alcanzados: las
        habilidades del tramo nuevo se añaden al permanente, así
        los disparos de «whenever / at the beginning» del nivel
        nuevo saltan después. Un texto continuo del tramo nuevo
        se aplica una vez al subir.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Un texto continuo del nivel nuevo («creatures you control
       get +1/+1») se aplica una sola vez, no como efecto
       continuo que se retira si la clase deja el campo.
     - La línea recordatorio «(Gain the next level as a sorcery
       to add its ability.)» no se interpreta.
     - La IA sube de nivel después de lanzar sus hechizos.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-sets 8';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = x => String((x && x.card && (x.card.en || x.card.oracle || x.card.oracle_en)) || (x && (x.en || x.oracle)) || '');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (s, who) => { try { logLine(s, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const refresh = () => { try { renderBoard(); } catch (e) {} };

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rs8.level': 'Clase: nivel {n}.',
        'rs8.levelUp': '{c} sube al nivel {n} por {cost}.',
        'rs8.levelBtn': 'Nv {n} · {cost}',
        'rs8.noMana': 'No puedes pagar el nivel {n} de {c}.',
        'rs8.max': '{c} ya está en el último nivel.'
      });
      Object.assign(I18N.en, {
        'rs8.level': 'Class: level {n}.',
        'rs8.levelUp': '{c} gains level {n} for {cost}.',
        'rs8.levelBtn': 'Lv {n} · {cost}',
        'rs8.noMana': 'You cannot pay for level {n} of {c}.',
        'rs8.max': '{c} is already at its last level.'
      });
      Object.assign(I18N.fr, {
        'rs8.level': 'Classe : niveau {n}.',
        'rs8.levelUp': '{c} passe au niveau {n} pour {cost}.',
        'rs8.levelBtn': 'Niv. {n} · {cost}',
        'rs8.noMana': 'Vous ne pouvez pas payer le niveau {n} de {c}.',
        'rs8.max': '{c} est déjà au dernier niveau.'
      });
    }
  } catch (e) {}

  /* ============================================================
     LECTURA DEL TEXTO EN TRAMOS
     ============================================================ */
  const COST_LEVEL = /^((?:\{[^}]*\}|[^:]){1,40}?):\s*level\s+([2-9])\s*\.?$/i;
  const PREFIX_LEVEL = /^level\s+([1-9])\s*[—–-]\s*(.*)$/i;
  const MANA_ONLY = /^(?:\{[^}]*\})+$/;
  const REMINDER = /^\(.*\)$/;

  function isClassCard(card) {
    const type = String((card && card.type) || '');
    if (/\bclass\b/i.test(type)) return true;
    return /:\s*level\s+[2-9]\s*\.?\s*$/im.test(txtOf(card));
  }

  /* devuelve [{level, cost, text}] del 1 al 3, o null si no es una clase */
  function classLevels(card) {
    if (!card || !isClassCard(card)) return null;
    const lines = txtOf(card).replace(/\r/g, '').split('\n').map(s => s.trim()).filter(Boolean);
    const segs = [];
    let cur = { level: 1, cost: null, lines: [] };
    segs.push(cur);
    let pending = null;                       /* «{2}: Level 2» sin su texto todavía */
    lines.forEach(line => {
      if (REMINDER.test(line)) return;
      const costLine = line.match(COST_LEVEL);
      if (costLine && (MANA_ONLY.test(costLine[1].trim()) || /\{[^}]*\}/.test(costLine[1]))) {
        cur = { level: Number(costLine[2]), cost: costLine[1].trim(), lines: [] };
        segs.push(cur);
        pending = cur;
        return;
      }
      const pref = line.match(PREFIX_LEVEL);
      if (pref) {
        const n = Number(pref[1]);
        const rest = pref[2].trim();
        let seg = segs.find(s => s.level === n);
        if (!seg) { seg = { level: n, cost: null, lines: [] }; segs.push(seg); }
        if (rest) seg.lines.push(rest);
        cur = seg;
        pending = null;
        return;
      }
      if (pending === cur || cur) cur.lines.push(line);
    });
    /* un tramo sin texto se fusiona con el anterior (coste suelto) */
    const out = segs
      .map(s => ({ level: s.level, cost: s.cost, text: s.lines.join('\n').trim() }))
      .filter(s => s.level >= 1)
      .sort((a, b) => a.level - b.level);
    if (!out.length || !out[0].text) return null;
    return out;
  }

  /* texto que vale en un nivel: los tramos hasta ese nivel */
  function classTextThrough(levels, n) {
    if (!levels || !levels.length) return '';
    return levels.filter(s => s.level <= (Number(n) || 1)).map(s => s.text).filter(Boolean).join('\n');
  }

  /* el permanente guarda el texto del nivel 1 al entrar */
  function classOnCast(card) {
    const levels = classLevels(card);
    if (!levels) return null;
    return Object.assign({}, card, { oracle: classTextThrough(levels, 1), faces: [] });
  }

  function classEnter(perm, card) {
    if (!perm) return false;
    const levels = classLevels(card);
    if (!levels) return false;
    perm._classLevels = levels;
    perm._classLevel = 1;
    perm.card = Object.assign({}, perm.card || card, { oracle: classTextThrough(levels, 1) });
    return true;
  }

  /* ============================================================
     SUBIR DE NIVEL
     ============================================================ */
  function nextSeg(perm) {
    if (!perm || !perm._classLevels) return null;
    const lvl = perm._classLevel || 1;
    return perm._classLevels.find(s => s.level === lvl + 1) || null;
  }

  function classPayable(P, seg) {
    if (!seg || !seg.cost) return false;
    try {
      if (typeof costOf !== 'function' || typeof canPay !== 'function') return true;
      return !!canPay(P, costOf({ mana: seg.cost }), 0);
    } catch (e) { return true; }
  }

  function classTimingOk(P) {
    if (!G || G.over) return false;
    if (P === G.you) return G.turn === 'you' && (G.phase === 'main1' || G.phase === 'main2');
    return G.turn === 'ai' && (G.phase === 'main1' || G.phase === 'main2');
  }

  function canLevelUp(P, perm) {
    if (!P || !perm || !perm._classLevels) return false;
    if (!classTimingOk(P)) return false;
    const seg = nextSeg(perm);
    if (!seg || !seg.cost) return false;
    return classPayable(P, seg);
  }

  function classLevelUp(P, perm) {
    if (!canLevelUp(P, perm)) {
      const seg = nextSeg(perm);
      if (P === G.you && typeof toast === 'function') {
        toast(seg ? T('rs8.noMana', { n: seg.level, c: nameOf(perm) }) : T('rs8.max', { c: nameOf(perm) }));
      }
      return false;
    }
    const seg = nextSeg(perm);
    try {
      if (typeof payMana === 'function' && !payMana(P, costOf({ mana: seg.cost }), 0)) return false;
    } catch (e) { return false; }
    const lvl = seg.level;
    perm._classLevel = lvl;
    perm.card = Object.assign({}, perm.card, { oracle: classTextThrough(perm._classLevels, lvl) });
    log(T('rs8.levelUp', { c: nameOf(perm), n: lvl, cost: seg.cost }), who(P));
    /* un texto continuo del tramo nuevo se aplica una vez; los disparos
       («when / whenever / at the beginning») esperan a su ventana */
    if (seg.text && !/^\s*(?:when|whenever|at the beginning|each (?:player|opponent)|if )/i.test(seg.text)) {
      try { applySpell(P, Object.assign({}, perm.card, { oracle: seg.text }), nameOf(perm), true); } catch (e) {}
    }
    refresh();
    return true;
  }

  /* la IA sube un nivel por clase en su fase principal */
  function aiLevelUp(P) {
    let n = 0;
    (((P && P.bf) || [])).forEach(perm => {
      let guard = 0;
      while (perm._classLevels && guard++ < 3 && canLevelUp(P, perm)) {
        if (!classLevelUp(P, perm)) break;
        n++;
      }
    });
    return n;
  }

  if (typeof aiCast === 'function') {
    const ai8Base = aiCast;
    try { window.__aiExtra = Object.assign(window.__aiExtra || {}, { levelUp: aiLevelUp }); } catch (e) {}
    aiCast = async function (P, max) {
      const r = await ai8Base.apply(this, arguments);
      try { aiLevelUp(P); } catch (e) {}
      return r;
    };
  }

  /* ============================================================
     ENGANCHE DE LANZAMIENTO
     ============================================================ */
  if (typeof playFromHand === 'function') {
    const play8Base = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      const nm = P && P.hand ? P.hand[idx] : null;
      let c = null;
      try { c = nm != null ? cardOfSafe(nm) : null; } catch (e) { c = null; }
      const clean = c ? classOnCast(c) : null;
      if (!clean) return play8Base.apply(this, arguments);
      const ids = {};
      ((P.bf || [])).forEach(x => { ids[x.id] = true; });
      const had = c.oracle;
      let ok = false;
      try {
        c.oracle = clean.oracle;
        ok = play8Base.apply(this, arguments);
      } finally { c.oracle = had; }
      if (ok) {
        try {
          const perm = ((P.bf || [])).find(x => !ids[x.id] && x.card && low(x.card.name) === low(c.name));
          if (perm) { classEnter(perm, c); refresh(); }
        } catch (e) {}
      }
      return ok;
    };
  }

  /* ============================================================
     INTERFAZ: botón de nivel en la clase
     ============================================================ */
  function paintClass() {
    if (typeof document === 'undefined' || !G.you) return;
    const zone = document.getElementById('jYouBf');
    if (!zone) return;
    const open = G.turn === 'you' && !G.over && (G.phase === 'main1' || G.phase === 'main2');
    zone.querySelectorAll('.bcard[data-perm]').forEach(el => {
      const perm = (G.you.bf || []).find(x => x.id === +el.dataset.perm);
      let b = el.querySelector('.rs8-lvl');
      const seg = perm && perm._classLevels ? nextSeg(perm) : null;
      if (seg && seg.cost && open) {
        if (!b) {
          b = document.createElement('button');
          b.className = 'rs8-lvl';
          b.type = 'button';
          b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); classLevelUp(G.you, perm); };
          el.appendChild(b);
        }
        b.textContent = 'Nv ' + seg.level;
        b.title = T('rs8.levelBtn', { n: seg.level, cost: seg.cost });
        b.disabled = !classPayable(G.you, seg);
      } else if (b) b.remove();
    });
  }

  if (typeof renderBoard === 'function') {
    const rb8Base = renderBoard;
    renderBoard = function () {
      const r = rb8Base.apply(this, arguments);
      try { paintClass(); } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES_SETS8 = {
    version: VERSION,
    isClassCard, classLevels, classTextThrough, classOnCast, classEnter,
    nextSeg, classPayable, classTimingOk, canLevelUp, classLevelUp, aiLevelUp,
    paintClass, playFromHandWrapped: typeof playFromHand === 'function' ? playFromHand : null
  };
})();
