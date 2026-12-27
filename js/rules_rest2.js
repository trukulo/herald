/* ============================================================
   rules-rest2 · tercer lote de reglas de Forge (resto de sets)
   ------------------------------------------------------------
   Mecánicas de este lote (34):
     Foretell, Warp, Sneak, Firebending, Aftermath, Spree, Backup,
     Craft, Improvise, Embalm, Awaken, Job select, Mayhem, Blitz,
     Surge, Beam me up, Emerge, Harmonize, Companion, Eternalize,
     Web-slinging, Increment, Storied, Escalate, Tiered, Paradigm,
     Devour, Echo, Extort, Fading, Miracle, Split second, Sunburst,
     Undaunted.

   Aproximaciones conscientes (van a PLAN-REGLAS.md):
     - Los costes alternativos se pagan con el coste impreso del
       hechizo; los descuentos generales del motor no se reaplican
       en las rutas directas (Foretell, Harmonize, Emerge...). Sí se
       respetan en Surge/Spree/Tiered/Escalate porque pasan por
       costOf y playFromHand.
     - Foretell solo se lanza con la API/automático; no tiene botón
       propio en la mano. Warp exilia al final del turno siguiente
       (el puente END_TURN_HOOKS corre al empezar el turno).
     - Sneak se ofrece por API; la IA no ataca con Sneak sola.
     - Craft transforma a la cara trasera si existe `faces`; si no,
       marca la permanente como fabricada.
     - Backup elige como objetivo otra criatura propia si existe (la
       de más poder) y, si no, la propia criatura.
     - Mayhem exige `noteDiscard`; se envuelve `discardOne` cuando
       el motor lo expone.
     - Increment aproxima el maná gastado con el valor de maná de la
       carta lanzada.
     - Extort paga siempre que se pueda al lanzar un hechizo.
     - Fading, Echo y Miracle tienen funciones reales y pruebas; su
       conexión automática es parcial (Fading en mantenimiento).
     - Paradigm resuelve copias en la primera fase principal solo
       cuando la capa recibe la llamada `paradigmMainPhase`.
     - Split second bloquea respuestas con `canRespond`; el motor no
       tiene cola de respuestas síncrona que envolver aquí.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;
  if (typeof window !== 'undefined' && window.REST2) return;

  const VERSION = 'rules-rest2 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const txtOf = c => String((c && (c.oracle || c.en || c.oracle_en || c.text)) || '');
  const cardName = c => (c && (c.name || c.card_name)) || '';
  const nameOfX = x => (x && (x.name || (x.card && x.card.name))) || '';
  const log = (s, w) => { try { if (typeof logLine === 'function') logLine(s, w); } catch (e) {} };
  const who = P => (G && P === G.you) ? 'you' : 'ai';
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es || {}, {
        'r2.spree': 'Spree: {c}', 'r2.spreeSub': 'Elige uno o más costes adicionales.',
        'r2.tiered': 'Tiered: {c}', 'r2.tieredSub': 'Elige un coste adicional.',
        'r2.escalate': 'Escalate: {c}', 'r2.escalateSub': 'Paga {e} por cada modo extra que elijas.'
      });
      Object.assign(I18N.en || {}, {
        'r2.spree': 'Spree: {c}', 'r2.spreeSub': 'Choose one or more additional costs.',
        'r2.tiered': 'Tiered: {c}', 'r2.tieredSub': 'Choose one additional cost.',
        'r2.escalate': 'Escalate: {c}', 'r2.escalateSub': 'Pay {e} for each mode you choose beyond the first.'
      });
      Object.assign(I18N.fr || {}, {
        'r2.spree': 'Spree : {c}', 'r2.spreeSub': 'Choisissez un ou plusieurs coûts supplémentaires.',
        'r2.tiered': 'Tiered : {c}', 'r2.tieredSub': 'Choisissez un coût supplémentaire.',
        'r2.escalate': 'Escalate : {c}', 'r2.escalateSub': 'Payez {e} pour chaque mode au-delà du premier.'
      });
    }
  } catch (e) {}
  const paint = () => { try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {} };
  const cardOfN = n => {
    try { if (typeof cardOfSafe === 'function') return cardOfSafe(n); } catch (e) {}
    try { if (typeof cardOf === 'function') return cardOf(n); } catch (e) {}
    return null;
  };
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const numOf = w => /^\d+$/.test(low(w)) ? Number(w) : (NUM[low(w)] || 1);
  const isOwnTurn = P => !!(G && P && G.turn === 'you' && P === G.you);
  const isCreature = x => {
    try { if (typeof isCreature === 'function') return !!isCreature(x); } catch (e) {}
    return !!(x && x.card && (x.card.creature || /creature/i.test(String(x.card.type || ''))));
  };
  const isArtifact = x => !!(x && x.card && /artifact/i.test(String(x.card.type || '')));
  const pwX = x => { try { return typeof pwOf === 'function' ? pwOf(x) : (Number(x && x.pow) + Number(x && x.a) + Number(x && x.ctr) || 0); } catch (e) { return Number(x && x.pow) || 0; } };
  const thX = x => { try { return typeof thOf === 'function' ? thOf(x) : (Number(x && x.tou) + Number(x && x.b) + Number(x && x.ctr) || 0); } catch (e) { return Number(x && x.tou) || 0; } };
  const addCtr = (x, n) => {
    try { if (typeof globalThis !== 'undefined' && typeof globalThis.addCtr === 'function') return globalThis.addCtr(x, n); } catch (e) {}
    if (x) x.ctr = (x.ctr || 0) + (Number(n) || 0);
    return x;
  };
  const drawN = (P, n) => {
    try { if (typeof drawCards === 'function') { drawCards(P, n); return; } } catch (e) {}
    try { if (typeof draw === 'function') { draw(P, n); return; } } catch (e) {}
    for (let i = 0; i < n; i++) { if (!P || !(P.lib || []).length) break; P.hand = P.hand || []; P.hand.push(P.lib.shift()); }
  };
  const gainLife = (P, n) => { try { if (window.RULES && typeof window.RULES.gainLife === 'function') { window.RULES.gainLife(P, n); return; } } catch (e) {} if (P) P.life = (P.life || 0) + n; };

  /* ---------- maná ---------- */
  function parseMana(str) {
    const out = { generic: 0, colors: {}, raw: str || '' };
    String(str || '').replace(/\{([^}]+)\}/g, (m, k) => {
      if (/^\d+$/.test(k)) out.generic += Number(k);
      else if (isManaPip(k.toUpperCase())) out.colors[k.toUpperCase()] = (out.colors[k.toUpperCase()] || 0) + 1;
      else if (k === 'X' || k === 'S') { /* X y snow no cuestan aquí */ }
      else out.generic += 1;
      return m;
    });
    return out;
  }
  function addCost(a, b) {
    const out = { generic: Number(a && a.generic) || 0, colors: Object.assign({}, (a && a.colors) || {}), raw: (a && a.raw) || '' };
    out.generic += Number(b && b.generic) || 0;
    Object.keys((b && b.colors) || {}).forEach(k => { out.colors[k] = (out.colors[k] || 0) + b.colors[k]; });
    return out;
  }
  function costTotal(c) {
    if (!c) return 0;
    return (Number(c.generic) || 0) + Object.keys(c.colors || {}).reduce((s, k) => s + (Number(c.colors[k]) || 0), 0);
  }
  function manaValue(card) {
    if (!card) return 0;
    if (card.cmc != null && isFinite(Number(card.cmc))) return Number(card.cmc);
    return costTotal(parseMana(card.mana || ''));
  }
  function canPayObj(P, cost) {
    try { if (typeof canPay === 'function') return !!canPay(P, cost, 0); } catch (e) {}
    if (P && typeof P.mana === 'number') return P.mana >= costTotal(cost);
    return true;
  }
  function payObj(P, cost) {
    try { if (typeof payMana === 'function') { const r = payMana(P, cost, 0); return r !== false && r !== null; } } catch (e) {}
    if (P && typeof P.mana === 'number') {
      const t = costTotal(cost);
      if (P.mana < t) return false;
      P.mana -= t;
      return true;
    }
    return true;
  }
  function payManaStr(P, str) { return payObj(P, parseMana(str)); }
  function canPayStr(P, str) { return canPayObj(P, parseMana(str)); }

  /* ---------- permanentes y zonas ---------- */
  function makePerm(P, card, opts) {
    opts = opts || {};
    G._rest2Gid = (G._rest2Gid || 600000) + 1;
    const c = Object.assign({}, card);
    const perm = {
      id: G._rest2Gid, name: c.name, card: c, tapped: !!opts.tapped, dmg: 0,
      summoning: !!opts.summoning, pow: c.pow, tou: c.tou, a: 0, b: 0, ctr: 0,
      token: !!opts.token
    };
    if (opts.token) perm.name = c.name;
    return perm;
  }
  function addKw(x, k) {
    if (!x || !k) return;
    const w = low(k);
    x._rest2Kw = x._rest2Kw || [];
    x._restKw = x._restKw || [];
    if (x._rest2Kw.map(low).indexOf(w) < 0) x._rest2Kw.push(w);
    if (x._restKw.map(low).indexOf(w) < 0) x._restKw.push(w);
    if (x.card) {
      x.card.kw = (x.card.kw || []).slice();
      if (x.card.kw.map(low).indexOf(w) < 0) x.card.kw.push(w);
    }
  }
  function hasKwText(card, k) {
    const w = low(k);
    if (!card) return false;
    if ((card.kw || []).map(low).indexOf(w) >= 0) return true;
    return new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(txtOf(card));
  }
  function removeFrom(list, name) {
    if (!Array.isArray(list)) return false;
    const i = list.findIndex(n => low(n) === low(name));
    if (i < 0) return false;
    list.splice(i, 1);
    return true;
  }
  function findPermByName(P, name) {
    return ((P && P.bf) || []).find(x => x && x.card && low(x.card.name) === low(name)) || null;
  }
  function spellEffect(P, text, srcName, srcCard) {
    if (!text) return false;
    const c = Object.assign({}, srcCard || {}, { name: srcName || (srcCard && srcCard.name) || '', oracle: text, en: text, oracle_en: text, creature: false, land: false, type: (srcCard && srcCard.type) || 'Spell' });
    try {
      if (typeof applySpell === 'function') return applySpell(P, c, srcName || c.name, true);
    } catch (e) {}
    return false;
  }
  function castCard(P, card, opts) {
    opts = opts || {};
    if (!P || !card) return false;
    let work = Object.assign({}, card);
    if (opts.oracle != null) {
      work.oracle = opts.oracle; work.en = opts.oracle; work.oracle_en = opts.oracle;
    }
    const wasSpent = G._rest2PaidMana;
    G._rest2PaidMana = opts.manaSpent != null ? opts.manaSpent : manaValue(card);
    G._rest2CastFrom = opts.from || G._rest2CastFrom || '';
    try {
      const permCard = typeof isPermanentCard === 'function' ? isPermanentCard(work) : !!(work.creature || /artifact|enchantment|planeswalker|battle/i.test(String(work.type || '')));
      if (permCard && !opts.spellOnly) {
        let perm = null;
        if (typeof instantiate === 'function') perm = instantiate(work.name, false, P.deck);
        if (!perm) perm = makePerm(P, work, {});
        perm.card = Object.assign({}, perm.card || {}, work);
        perm.name = work.name || perm.name;
        if (work.pow != null) perm.pow = work.pow;
        if (work.tou != null) perm.tou = work.tou;
        perm.tapped = !!opts.tapped;
        perm.summoning = opts.tapped ? false : !(hasKwText(work, 'haste') || opts.haste);
        if (opts.haste) addKw(perm, 'haste');
        if (opts.counters) addCtr(perm, opts.counters);
        P.bf = P.bf || [];
        P.bf.push(perm);
        if (typeof applyTrigger === 'function') applyTrigger(P, perm, 'etb');
        if (opts.afterCast) opts.afterCast(perm);
        return perm;
      }
      if (typeof applySpell === 'function') applySpell(P, work, work.name || '', false);
      return true;
    } finally {
      G._rest2PaidMana = wasSpent;
      G._rest2CastFrom = '';
    }
  }

  /* ============================================================
     1 · Foretell
     ============================================================ */
  function foretellInfo(card) {
    const o = txtOf(card);
    const m = o.match(/\bforetell\s+((?:\{[^}]+\})+)/i);
    return m ? { mana: m[1] } : null;
  }
  function foretellCostOf(card) { const i = foretellInfo(card); return i ? parseMana(i.mana) : null; }
  function stripLine(card, re) {
    const o = txtOf(card);
    const t = o.split('\n').map(line => re.test(line) ? '' : line).filter(x => String(x).trim()).join('\n').replace(/\s{2,}/g, ' ').trim();
    return Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
  }
  function canForetell(P, card) {
    if (!P || !card) return false;
    if (!foretellInfo(card) || card.land) return false;
    if (!isOwnTurn(P)) return false;
    return canPayStr(P, '{2}');
  }
  function doForetell(P, idx) {
    if (!P || !P.hand || idx < 0 || P.hand[idx] == null) return false;
    const name = P.hand[idx];
    const card = cardOfN(name);
    if (!card || !canForetell(P, card)) return false;
    if (!payManaStr(P, '{2}')) return false;
    P.hand.splice(idx, 1);
    P.exile = P.exile || [];
    P.exile.push(name);
    P._foretold = P._foretold || {};
    P._foretold[low(name)] = { name: name, turn: (G && G.turnNo) || 0 };
    log('Foretell: ' + name + ' exiliada boca abajo', who(P));
    paint();
    return true;
  }
  function isForetold(P, name) { return !!(P && P._foretold && P._foretold[low(name)]); }
  function castForetold(P, name) {
    if (!P || !isForetold(P, name)) return false;
    const rec = P._foretold[low(name)];
    const turn = (G && G.turnNo) || 0;
    if (rec.turn && turn && turn <= rec.turn) return false;
    const card = cardOfN(name) || rec.card;
    if (!card) return false;
    const info = foretellInfo(card);
    if (!info || !payManaStr(P, info.mana)) return false;
    if (!removeFrom(P.exile || [], name)) return false;
    delete P._foretold[low(name)];
    let work = card;
    const lineRe = /\bforetell\b/i;
    if (txtOf(card).split('\n').some(l => lineRe.test(l))) work = stripLine(card, lineRe);
    else {
      const t = txtOf(card).replace(/\bforetell\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').trim();
      work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    }
    G._rest2Foretell = { P: P, name: low(card.name), turn: turn };
    try {
      const r = castCard(P, work, { from: 'foretell' });
      if (r && r.bf && P.bf && P.bf.indexOf(r) >= 0) r._castForetold = true;
      else if (r && r.card) r._castForetold = true;
      return !!r;
    } finally { G._rest2Foretell = null; }
  }

  /* ============================================================
     2 · Aftermath
     ============================================================ */
  function splitFaceList(card) {
    if (!card) return [];
    if (Array.isArray(card.faces) && card.faces.length >= 2) return card.faces;
    const nm = String(card.name || '');
    const o = txtOf(card);
    if (/\s\/\/\s/.test(nm) || /aftermath/i.test(o)) {
      const names = nm.split(/\s\/\/\s/);
      const texts = o.split(/\s\/\/\s/);
      if (names.length >= 2) {
        return names.map((n, i) => ({ name: n, oracle: texts[i] || '', en: texts[i] || '', type: card.type || '', mana: i === 1 && card.mana2 ? card.mana2 : (card.mana || ''), pow: card.pow, tou: card.tou, creature: card.creature, ci: card.ci, colors: card.colors }));
      }
    }
    return [];
  }
  function aftermathInfo(card) {
    if (!card) return null;
    const faces = splitFaceList(card);
    if (faces.length >= 2) {
      const f2 = faces[1];
      if (/aftermath/i.test(txtOf(f2))) return { faceIndex: 1, name: f2.name || card.name, mana: f2.mana || '', oracle: stripAftermath(txtOf(f2)), face: f2 };
    }
    const o = txtOf(card);
    if (/aftermath/i.test(o)) {
      const parts = o.split(/\s\/\/\s/);
      if (parts.length >= 2) {
        const f2 = { name: String(card.name || '').split(/\s\/\/\s/)[1] || card.name, oracle: stripAftermath(parts[1]), en: stripAftermath(parts[1]), type: card.type || '', mana: card.mana2 || '', creature: false };
        return { faceIndex: 1, name: f2.name, mana: f2.mana, oracle: f2.oracle, face: f2 };
      }
    }
    return null;
  }
  function stripAftermath(text) {
    return String(text || '').replace(/\bAftermath\b[^.\n]*\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
  }
  function aftermathCast(P, gyName) {
    if (!P || !P.gy) return false;
    const name = gyName || null;
    const idx = name != null ? P.gy.findIndex(n => low(n) === low(name)) : 0;
    if (idx < 0 || P.gy[idx] == null) return false;
    const card = cardOfN(P.gy[idx]);
    const info = card && aftermathInfo(card);
    if (!info || !canPayStr(P, info.mana)) return false;
    if (!payManaStr(P, info.mana)) return false;
    const gyNameReal = P.gy[idx];
    P.gy.splice(idx, 1);
    P.exile = P.exile || [];
    P.exile.push(card.name || gyNameReal);
    const spell = Object.assign({}, card, { name: info.name, oracle: info.oracle, en: info.oracle, oracle_en: info.oracle, type: (info.face && info.face.type) || card.type || 'Instant', creature: false, land: false, mana: info.mana, faces: [] });
    G._rest2Aftermath = true;
    try { spellEffect(P, info.oracle, info.name, spell); } finally { G._rest2Aftermath = false; }
    log('Aftermath: ' + info.name + ' lanzado desde el cementerio', who(P));
    paint();
    return true;
  }

  /* ============================================================
     3 · Spree
     ============================================================ */
  function spreeInfo(card) {
    const o = txtOf(card);
    if (!/spree\s*\(/i.test(o)) return null;
    const modes = [];
    String(o).replace(/\r/g, '').split('\n').forEach(line => {
      const m = line.match(/^\s*\+\s*((?:\{[^}]+\})+)\s*[—–-]\s*(.+)$/);
      if (m) modes.push({ cost: m[1], text: m[2].trim() });
    });
    if (!modes.length) {
      const re = /\+\s*((?:\{[^}]+\})+)\s*[—–-]\s*([^+\n]+)/g;
      let m;
      while ((m = re.exec(o))) modes.push({ cost: m[1], text: m[2].trim() });
    }
    return modes.length ? { modes: modes } : null;
  }
  function spreeAdditional(card, chosen) {
    const info = spreeInfo(card);
    if (!info) return { generic: 0, colors: {} };
    const out = { generic: 0, colors: {} };
    (chosen || []).forEach(i => {
      const m = info.modes[i];
      if (!m) return;
      const c = parseMana(m.cost);
      out.generic += c.generic;
      Object.keys(c.colors).forEach(k => { out.colors[k] = (out.colors[k] || 0) + c.colors[k]; });
    });
    return out;
  }
  function spreeCostObj(card, chosen) {
    return addCost(parseMana(card && card.mana), spreeAdditional(card, chosen));
  }
  function spreeProxy(card, chosen) {
    const re = /^\s*(?:spree\b|\+)/i;
    const o = txtOf(card).split('\n').filter(l => !re.test(l)).join('\n').trim();
    return Object.assign({}, card, { oracle: o, en: o, oracle_en: o });
  }
  function applySpree(P, card, chosen) {
    const info = spreeInfo(card);
    if (!info) return 0;
    const pick = (chosen || []).filter(i => !!info.modes[i]);
    let n = 0;
    pick.forEach(i => {
      const m = info.modes[i];
      if (spellEffect(P, m.text, card.name, card)) n++;
    });
    return n;
  }
  function spreeCast(P, card, chosen) {
    if (!card || !spreeInfo(card)) return false;
    const pick = (chosen || []);
    if (!pick.length) return false;
    const cost = spreeCostObj(card, pick);
    if (!canPayObj(P, cost)) return false;
    if (!payObj(P, cost)) return false;
    const proxy = spreeProxy(card, pick);
    if (typeof applySpell === 'function') applySpell(P, Object.assign({}, proxy, { oracle: '' }), card.name, false);
    applySpree(P, card, pick);
    return true;
  }

  /* ============================================================
     4 · Backup
     ============================================================ */
  function backupInfo(card) {
    const o = txtOf(card);
    const m = o.match(/\bbackup\s+(\d+)/i);
    if (!m) return null;
    const lines = o.split('\n');
    let idx = lines.findIndex(l => /\bbackup\s+\d+/i.test(l));
    let abilities = [];
    if (idx >= 0) {
      let rest = lines[idx].replace(/^.*?\bbackup\s+\d+\s*/i, '');
      /* quita el recordatorio entre paréntesis de la línea de backup */
      rest = rest.replace(/\([^)]*\)/g, '').trim();
      if (rest) abilities.push(rest);
      abilities = abilities.concat(lines.slice(idx + 1).map(x => x.trim()).filter(Boolean));
    }
    return { n: Number(m[1]) || 0, abilities: abilities.join('\n').trim() };
  }
  const BACKUP_KWS = ['flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'reach', 'trample', 'vigilance', 'menace', 'ward'];
  function backupGrantedKeywords(card, abilities) {
    const text = low((abilities || '') + ' ' + txtOf(card).replace(/\([^)]*\)/g, ' '));
    const own = (card && card.kw || []).map(low);
    return BACKUP_KWS.filter(k => own.indexOf(k) >= 0 || new RegExp('\\b' + k + '\\b', 'i').test(text));
  }
  function applyBackup(P, perm, target) {
    const info = perm && perm.card && backupInfo(perm.card);
    if (!info || !target) return false;
    if (info.n > 0) addCtr(target, info.n);
    if (target !== perm) {
      const kws = backupGrantedKeywords(perm.card, info.abilities);
      kws.forEach(k => addKw(target, k));
      const granted = (info.abilities || '').split('\n').filter(l => l && !BACKUP_KWS.some(k => low(l) === k)).join('\n');
      if (granted) {
        if (!target._rest2OrigOracle) target._rest2OrigOracle = txtOf(target.card);
        const nt = (txtOf(target.card) + '\n' + granted).trim();
        target.card = Object.assign({}, target.card, { oracle: nt, en: nt, oracle_en: nt });
        target._rest2BackupText = granted;
        target._rest2GrantTurn = (G && G.turnNo) || 0;
      }
      target._rest2BackupFrom = perm.card.name;
    }
    log('Backup ' + info.n + ': ' + nameOfX(target), who(P));
    return true;
  }
  function backupCandidates(P, perm) {
    const list = ((P && P.bf) || []).filter(x => x && x !== perm && isCreature(x));
    list.sort((a, b) => pwX(b) - pwX(a));
    return list;
  }
  function autoBackup(P, perm) {
    const cands = backupCandidates(P, perm);
    return applyBackup(P, perm, cands[0] || perm);
  }

  /* ============================================================
     5 · Craft
     ============================================================ */
  function craftInfo(card) {
    const o = txtOf(card);
    const m = o.match(/\bcraft with ([^{(\n]+?)\s*((?:\{[^}]+\})+)/i);
    if (!m) return null;
    return { with: m[1].trim(), mana: m[2] };
  }
  function craftMaterials(P, perm) {
    const info = perm && perm.card && craftInfo(perm.card);
    if (!info) return [];
    const out = [];
    const wantArtifact = /artifact/i.test(info.with);
    const wantCrea = /creature/i.test(info.with);
    ((P && P.bf) || []).forEach(x => {
      if (!x || x === perm || !x.card) return;
      if (wantArtifact && !isArtifact(x)) return;
      if (wantCrea && !isCreature(x)) return;
      out.push({ zone: 'bf', perm: x, name: nameOfX(x), card: x.card });
    });
    ((P && P.gy) || []).forEach((nm, i) => {
      const c = cardOfN(nm);
      if (!c) return;
      if (wantArtifact && !/artifact/i.test(String(c.type || ''))) return;
      if (wantCrea && !/creature/i.test(String(c.type || ''))) return;
      out.push({ zone: 'gy', idx: i, name: nm, card: c });
    });
    return out;
  }
  function canCraft(P, perm) {
    if (!perm || !perm.card || !craftInfo(perm.card)) return false;
    if (!isOwnTurn(P)) return false;
    const info = craftInfo(perm.card);
    if (!canPayStr(P, info.mana)) return false;
    return craftMaterials(P, perm).length > 0;
  }
  function doCraft(P, perm, material) {
    if (!P || !perm || !perm.card) return false;
    const info = craftInfo(perm.card);
    if (!info || !material) return false;
    if (!canPayStr(P, info.mana)) return false;
    if (!payManaStr(P, info.mana)) return false;
    /* exiliar material y la propia carta */
    if (material.zone === 'bf' && material.perm) {
      const i = (P.bf || []).indexOf(material.perm);
      if (i >= 0) P.bf.splice(i, 1);
      if (material.perm.card) { P.exile = P.exile || []; P.exile.push(material.perm.card.name); }
    } else if (material.zone === 'gy') {
      const i = (P.gy || []).findIndex(n => low(n) === low(material.name));
      if (i >= 0) P.gy.splice(i, 1);
      P.exile = P.exile || [];
      P.exile.push(material.name);
    }
    const bi = (P.bf || []).indexOf(perm);
    if (bi >= 0) P.bf.splice(bi, 1);
    P.exile = P.exile || [];
    P.exile.push(perm.card.name);
    const faces = Array.isArray(perm.card.faces) ? perm.card.faces : [];
    let back = faces.length >= 2 ? Object.assign({}, perm.card, faces[1]) : null;
    if (!back) {
      const nm = String(perm.card.name || '').split(/\s\/\/\s/);
      if (nm.length >= 2) back = Object.assign({}, perm.card, { name: nm[1] });
    }
    if (!back) {
      back = Object.assign({}, perm.card, { _crafted: true });
    } else {
      back.name = back.name || String(perm.card.name || '').split(/\s\/\/\s/)[1] || perm.card.name;
      back.faces = perm.card.faces;
    }
    let np = null;
    if (typeof instantiate === 'function') np = instantiate(back.name, false, P.deck);
    if (!np) np = makePerm(P, back, {});
    np.card = Object.assign({}, np.card || {}, back);
    np.name = back.name;
    np.tapped = false;
    np.summoning = false;
    np._crafted = true;
    P.bf = P.bf || [];
    P.bf.push(np);
    if (typeof applyTrigger === 'function') applyTrigger(P, np, 'etb');
    log('Craft: ' + np.name, who(P));
    paint();
    return np;
  }

  /* ============================================================
     6 · Improvise
     ============================================================ */
  function withImprovise(card) { return /\bimprovise\b/i.test(txtOf(card)); }
  function improviseArtifacts(P, exclude) {
    return ((P && P.bf) || []).filter(x => x && x !== exclude && !x.tapped && isArtifact(x));
  }
  function improviseCostOf(card, count) {
    const c = parseMana(card && card.mana);
    c.generic = Math.max(0, c.generic - Math.max(0, Number(count) || 0));
    return c;
  }
  function improviseDiscount(card, count) { return improviseCostOf(card, count); }
  function tapArtifactsForImprovise(P, n, exclude) {
    const pool = improviseArtifacts(P, exclude).slice(0, Math.max(0, Number(n) || 0));
    pool.forEach(x => { x.tapped = true; });
    return pool;
  }
  function commitImprovise(P, card, count) {
    const k = Math.max(0, Number(count) || 0);
    const tapped = tapArtifactsForImprovise(P, k, card && card._perm);
    return { tapped: tapped, discount: Math.min(k, tapped.length) };
  }

  /* ============================================================
     7 · Embalm y 18 · Eternalize
     ============================================================ */
  function embalmInfo(card) { const m = txtOf(card).match(/\bembalm\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function eternalizeInfo(card) { const m = txtOf(card).match(/\beternalize\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function stripKeyword(card, word) {
    const t = txtOf(card).replace(new RegExp('\\b' + word + '\\s+(?:\\{[^}]+\\})+(?:\\s*\\([^)]*\\))?\\.?', 'gi'), '').replace(/\s{2,}/g, ' ').trim();
    return Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
  }
  function gyCopyCandidates(P, kind) {
    const test = kind === 'eternalize' ? eternalizeInfo : embalmInfo;
    return ((P && P.gy) || []).map((nm, i) => ({ idx: i, name: nm, card: cardOfN(nm) })).filter(x => x.card && test(x.card));
  }
  function tokenCopyPerm(P, card, opts) {
    const o = stripKeyword(card, opts.kind);
    const type = String(o.type || 'Creature');
    const zombieType = type.replace(/\bCreature\b/i, 'Creature').replace(/\s+—\s+/, ' — ');
    const c = Object.assign({}, o, {
      name: o.name || cardName(card),
      mana: '',
      colors: [opts.color || 'W'],
      ci: (o.ci || []).slice(),
      type: zombieType + (/zombie/i.test(type) ? '' : ' Zombie'),
      oracle: txtOf(stripKeyword(card, opts.kind)),
      en: txtOf(stripKeyword(card, opts.kind)),
      oracle_en: txtOf(stripKeyword(card, opts.kind))
    });
    if (opts.pt) { c.pow = opts.pt.p; c.tou = opts.pt.t; }
    if (card.kw) c.kw = card.kw.slice();
    const perm = makePerm(P, c, { token: true, summoning: !hasKwText(c, 'haste') });
    perm.token = true;
    P.bf = P.bf || [];
    P.bf.push(perm);
    if (typeof applyTrigger === 'function') applyTrigger(P, perm, 'etb');
    return perm;
  }
  function doEmbalm(P, gyName) {
    if (!P || !P.gy) return false;
    const name = gyName != null ? gyName : P.gy[0];
    const idx = P.gy.findIndex(n => low(n) === low(name));
    if (idx < 0) return false;
    const card = cardOfN(P.gy[idx]);
    const info = card && embalmInfo(card);
    if (!info || !canPayStr(P, info.mana)) return false;
    if (!payManaStr(P, info.mana)) return false;
    P.gy.splice(idx, 1);
    P.exile = P.exile || [];
    P.exile.push(card.name || name);
    const perm = tokenCopyPerm(P, card, { kind: 'embalm', color: 'W' });
    log('Embalm: ' + cardName(card), who(P));
    paint();
    return perm;
  }
  function doEternalize(P, gyName) {
    if (!P || !P.gy) return false;
    const name = gyName != null ? gyName : P.gy[0];
    const idx = P.gy.findIndex(n => low(n) === low(name));
    if (idx < 0) return false;
    const card = cardOfN(P.gy[idx]);
    const info = card && eternalizeInfo(card);
    if (!info || !canPayStr(P, info.mana)) return false;
    if (!payManaStr(P, info.mana)) return false;
    P.gy.splice(idx, 1);
    P.exile = P.exile || [];
    P.exile.push(card.name || name);
    const perm = tokenCopyPerm(P, card, { kind: 'eternalize', color: 'B', pt: { p: 4, t: 4 } });
    log('Eternalize: ' + cardName(card), who(P));
    paint();
    return perm;
  }

  /* ============================================================
     8 · Awaken
     ============================================================ */
  function awakenInfo(card) {
    const m = txtOf(card).match(/\bawaken\s+(\d+)\s*[—–-]\s*((?:\{[^}]+\})+)/i);
    return m ? { n: Number(m[1]) || 0, mana: m[2] } : null;
  }
  function awakenCost(card) { const i = awakenInfo(card); return i ? parseMana(i.mana) : null; }
  function awakenLandCandidates(P) {
    return ((P && P.bf) || []).filter(x => x && x.card && (x.card.land || /\bland\b/i.test(String(x.card.type || ''))) && !x._rest2Awakened);
  }
  function doAwaken(P, landPerm, n) {
    if (!landPerm || !landPerm.card) return false;
    const num = Number(n) || 0;
    if (num > 0) addCtr(landPerm, num);
    const ty = String(landPerm.card.type || 'Land');
    const nt = /creature/i.test(ty) ? ty : (ty + ' Creature — Elemental');
    landPerm.card = Object.assign({}, landPerm.card, { creature: true, type: nt, oracle: txtOf(landPerm.card) });
    landPerm._rest2Awakened = true;
    landPerm.summoning = false;
    addKw(landPerm, 'haste');
    if (landPerm.pow == null) landPerm.pow = 0;
    if (landPerm.tou == null) landPerm.tou = 0;
    log('Awaken ' + num + ': ' + nameOfX(landPerm), who(P));
    return true;
  }
  function awakenCast(P, handIdx, landPerm) {
    if (!P || !P.hand || handIdx < 0 || P.hand[handIdx] == null) return false;
    const card = cardOfN(P.hand[handIdx]);
    const info = card && awakenInfo(card);
    if (!info || !landPerm) return false;
    if (!canPayStr(P, info.mana)) return false;
    if (!payManaStr(P, info.mana)) return false;
    P.hand.splice(handIdx, 1);
    const t = txtOf(card).replace(/\bawaken\s+\d+\s*[—–-]\s*(?:\{[^}]+\})+(?:\s*\([^)]*\))?\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    doAwaken(P, landPerm, info.n);
    const r = castCard(P, work, { from: 'awaken', spellOnly: false, manaSpent: costTotal(parseMana(info.mana)) });
    paint();
    return r;
  }

  /* ============================================================
     9 · Job select
     ============================================================ */
  function jobSelectInfo(card) { return /\bjob select\b/i.test(txtOf(card)) ? { text: 'Job select' } : null; }
  function applyJobSelect(P, perm) {
    if (!P || !perm || !perm.card) return null;
    if (!jobSelectInfo(perm.card)) return null;
    let tok = null;
    try {
      if (typeof spawnToken === 'function') tok = spawnToken(P, { name: 'Hero', creature: true, cols: [], kw: [], pt: { p: 1, t: 1 } });
    } catch (e) {}
    if (!tok) {
      const c = { name: 'Hero', type: 'Token Creature — Hero', creature: true, colors: [], ci: [], kw: [], oracle: '', pow: 1, tou: 1 };
      tok = makePerm(P, c, { token: true, summoning: true });
      tok.name = 'Hero';
      P.bf = P.bf || [];
      P.bf.push(tok);
    }
    perm.equipTo = tok.id;
    perm._jobToken = tok.id;
    log('Job select: ' + nameOfX(perm) + ' se equipa a Hero', who(P));
    return tok;
  }

  /* ============================================================
     10 · Mayhem
     ============================================================ */
  function mayhemInfo(card) { const m = txtOf(card).match(/\bmayhem\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function noteDiscard(P, name) {
    if (!P || name == null) return;
    P._rest2Discarded = P._rest2Discarded || {};
    P._rest2Discarded[low(name)] = (G && G.turnNo) || 0;
  }
  function mayhemOK(P, card) {
    if (!P || !card || !mayhemInfo(card)) return false;
    const turn = (G && G.turnNo) || 0;
    return !!(P._rest2Discarded && P._rest2Discarded[low(card.name)] === turn);
  }
  function mayhemCast(P, gyName) {
    if (!P || !P.gy || gyName == null) return false;
    const idx = P.gy.findIndex(n => low(n) === low(gyName));
    if (idx < 0) return false;
    const card = cardOfN(P.gy[idx]);
    if (!mayhemOK(P, card)) return false;
    const info = mayhemInfo(card);
    if (!canPayStr(P, info.mana) || !payManaStr(P, info.mana)) return false;
    P.gy.splice(idx, 1);
    const t = txtOf(card).replace(/\bmayhem\s+(?:\{[^}]+\})+\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    const r = castCard(P, work, { from: 'mayhem', manaSpent: costTotal(parseMana(info.mana)) });
    log('Mayhem: ' + cardName(card), who(P));
    paint();
    return r;
  }

  /* ============================================================
     11 · Blitz
     ============================================================ */
  function blitzInfo(card) { const m = txtOf(card).match(/\bblitz\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function blitzCost(card) { const i = blitzInfo(card); return i ? parseMana(i.mana) : null; }
  function markBlitz(P, perm) {
    if (!P || !perm || !perm.card) return false;
    perm._rest2Blitz = true;
    addKw(perm, 'haste');
    perm.summoning = false;
    const add = 'When this creature dies, draw a card.';
    if (!perm._rest2OrigOracle) perm._rest2OrigOracle = txtOf(perm.card);
    if (!/when this creature dies, draw a card/i.test(txtOf(perm.card))) {
      const nt = (txtOf(perm.card) + '\n' + add).trim();
      perm.card = Object.assign({}, perm.card, { oracle: nt, en: nt, oracle_en: nt });
    }
    return true;
  }
  function blitzCast(P, handIdx) {
    if (!P || !P.hand || handIdx < 0 || P.hand[handIdx] == null) return false;
    const name = P.hand[handIdx];
    const card = cardOfN(name);
    const info = card && blitzInfo(card);
    if (!info || !canPayStr(P, info.mana)) return false;
    if (!payManaStr(P, info.mana)) return false;
    P.hand.splice(handIdx, 1);
    const t = txtOf(card).replace(/\bblitz\s+(?:\{[^}]+\})+\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    const perm = castCard(P, work, { from: 'blitz', haste: true, manaSpent: costTotal(parseMana(info.mana)) });
    if (perm && perm.card) markBlitz(P, perm);
    log('Blitz: ' + cardName(card), who(P));
    paint();
    return perm;
  }

  /* ============================================================
     12 · Surge
     ============================================================ */
  function surgeInfo(card) { const m = txtOf(card).match(/\bsurge\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function noteSpellCast(P) {
    if (!P) return;
    const turn = (G && G.turnNo) || 0;
    if (P._rest2SpellTurn !== turn) { P._rest2SpellTurn = turn; P._rest2SpellCount = 0; }
    P._rest2SpellCount = (P._rest2SpellCount || 0) + 1;
  }
  function surgeOK(P) {
    if (!P) return false;
    const turn = (G && G.turnNo) || 0;
    return P._rest2SpellTurn === turn && (P._rest2SpellCount || 0) >= 1;
  }
  function surgeCost(card) { const s = surgeInfo(card); return s ? parseMana(s.mana) : null; }

  /* ============================================================
     13 · Beam me up
     ============================================================ */
  function beamMeUpInfo(card) { const m = txtOf(card).match(/\bbeam me up\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function beamMeUpCandidates(P) { return ((P && P.bf) || []).filter(x => x && isCreature(x)); }
  function beamMeUpCast(P, gyName, creaturePerm) {
    if (!P || !P.gy || !creaturePerm) return false;
    const idx = P.gy.findIndex(n => low(n) === low(gyName));
    if (idx < 0) return false;
    const card = cardOfN(P.gy[idx]);
    const info = card && beamMeUpInfo(card);
    if (!info || !canPayStr(P, info.mana)) return false;
    if (!(P.bf || []).includes(creaturePerm)) return false;
    if (!payManaStr(P, info.mana)) return false;
    const bi = P.bf.indexOf(creaturePerm);
    P.bf.splice(bi, 1);
    P.hand = P.hand || [];
    P.hand.push(creaturePerm.card ? creaturePerm.card.name : creaturePerm.name);
    P.gy.splice(idx, 1);
    P.exile = P.exile || [];
    P.exile.push(card.name || gyName);
    const t = txtOf(card).replace(/\bbeam me up\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    spellEffect(P, t, card.name, card);
    log('Beam me up: ' + cardName(card), who(P));
    paint();
    return true;
  }

  /* ============================================================
     14 · Emerge
     ============================================================ */
  function emergeInfo(card) { const m = txtOf(card).match(/\bemerge\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function emergeCostFor(card, creature) {
    const i = emergeInfo(card);
    if (!i) return null;
    const c = parseMana(i.mana);
    const mv = creature ? (creature.cmc != null ? Number(creature.cmc) : manaValue(creature)) : 0;
    c.generic = Math.max(0, c.generic - Math.max(0, mv));
    return c;
  }
  function emergeCandidates(P, card) {
    return ((P && P.bf) || []).filter(x => x && isCreature(x) && canPayObj(P, emergeCostFor(card, x.card || {})));
  }
  function emergeCast(P, handIdx, sacPerm) {
    if (!P || !P.hand || handIdx < 0 || P.hand[handIdx] == null || !sacPerm) return false;
    const card = cardOfN(P.hand[handIdx]);
    const info = card && emergeInfo(card);
    if (!info || !(P.bf || []).includes(sacPerm)) return false;
    const cost = emergeCostFor(card, sacPerm.card || {});
    if (!canPayObj(P, cost) || !payObj(P, cost)) return false;
    P.hand.splice(handIdx, 1);
    const bi = P.bf.indexOf(sacPerm);
    P.bf.splice(bi, 1);
    P.gy = P.gy || [];
    P.gy.push(sacPerm.card ? sacPerm.card.name : sacPerm.name);
    const t = txtOf(card).replace(/\bemerge\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    const r = castCard(P, work, { from: 'emerge', manaSpent: costTotal(cost) });
    log('Emerge: ' + cardName(card), who(P));
    paint();
    return r;
  }

  /* ============================================================
     15 · Harmonize
     ============================================================ */
  function harmonizeInfo(card) { const m = txtOf(card).match(/\bharmonize\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function harmonizeCostFor(card, tapPerm) {
    const i = harmonizeInfo(card);
    if (!i) return null;
    const c = parseMana(i.mana);
    const p = tapPerm ? Math.max(0, pwX(tapPerm)) : 0;
    c.generic = Math.max(0, c.generic - p);
    return c;
  }
  function harmonizeCast(P, gyName, tapPerm) {
    if (!P || !P.gy) return false;
    const idx = P.gy.findIndex(n => low(n) === low(gyName));
    if (idx < 0) return false;
    const card = cardOfN(P.gy[idx]);
    const info = card && harmonizeInfo(card);
    if (!info) return false;
    const cost = harmonizeCostFor(card, tapPerm);
    if (!canPayObj(P, cost) || !payObj(P, cost)) return false;
    if (tapPerm && P.bf && P.bf.includes(tapPerm)) tapPerm.tapped = true;
    P.gy.splice(idx, 1);
    P.exile = P.exile || [];
    P.exile.push(card.name || gyName);
    const t = txtOf(card).replace(/\bharmonize\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    spellEffect(P, t, card.name, card);
    log('Harmonize: ' + cardName(card), who(P));
    paint();
    return true;
  }

  /* ============================================================
     16 · Companion
     ============================================================ */
  function companionInfo(card) {
    const m = txtOf(card).match(/\bcompanion\s*[—–-]\s*([^\n(]+)/i);
    return m ? { condition: m[1].trim() } : null;
  }
  function companionDeckOk(card, deckCards) {
    const info = card && companionInfo(card);
    if (!info) return false;
    const cond = low(info.condition);
    const cards = deckCards || [];
    if (/even mana values/.test(cond)) return cards.every(c => manaValue(c) % 2 === 0);
    if (/only cards with mana value 3 or greater and land cards/.test(cond)) return cards.every(c => c.land || manaValue(c) >= 3);
    if (/no card in your starting deck has more than one of the same mana symbol/.test(cond)) {
      return cards.every(c => {
        const counts = {};
        return !Object.keys(parseMana(c.mana).colors).some(k => (parseMana(c.mana).colors[k] || 0) > 1);
      });
    }
    if (/each creature card in your starting deck is a/.test(cond)) {
      const ok = (cond.match(/\b(?:a|an) ([a-z, or]+) card/) || [])[1] || '';
      const allowed = ok.split(/\s*,\s*|\s+or\s+/).map(s => s.replace(/\bcard\b/, '').trim()).filter(Boolean);
      if (!allowed.length) return true;
      return cards.every(c => !/creature/i.test(String(c.type || '')) || allowed.some(t => new RegExp('\\b' + t + '\\b', 'i').test(String(c.type || ''))));
    }
    if (/no card in your starting deck has more than one/.test(cond)) return true;
    return true;
  }
  function companionPay(P, card) {
    if (!P || !card || !companionInfo(card)) return false;
    if (!isOwnTurn(P)) return false;
    if (!canPayStr(P, '{3}')) return false;
    if (!payManaStr(P, '{3}')) return false;
    P.hand = P.hand || [];
    P.hand.push(card.name);
    log('Companion: ' + card.name + ' a la mano', who(P));
    paint();
    return true;
  }

  /* ============================================================
     17 · Web-slinging
     ============================================================ */
  function webSlingingInfo(card) { const m = txtOf(card).match(/\bweb-slinging\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function webSlingingCandidates(P) { return ((P && P.bf) || []).filter(x => x && isCreature(x) && x.tapped); }
  function webSlingingCast(P, handIdx, tappedPerm) {
    if (!P || !P.hand || handIdx < 0 || P.hand[handIdx] == null || !tappedPerm) return false;
    const name = P.hand[handIdx];
    const card = cardOfN(name);
    const info = card && webSlingingInfo(card);
    if (!info) return false;
    if (!tappedPerm.tapped || !(P.bf || []).includes(tappedPerm)) return false;
    if (!canPayStr(P, info.mana) || !payManaStr(P, info.mana)) return false;
    const returnedMv = manaValue(tappedPerm.card || {});
    const bi = P.bf.indexOf(tappedPerm);
    P.bf.splice(bi, 1);
    P.hand = P.hand || [];
    P.hand.push(tappedPerm.card ? tappedPerm.card.name : tappedPerm.name);
    P.hand.splice(P.hand.indexOf(name), 1);
    const t = txtOf(card).replace(/\bweb-slinging\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    const counters = /cast using web-slinging/i.test(txtOf(card)) && /\+1\/\+1 counter/i.test(txtOf(card)) ? returnedMv : 0;
    const r = castCard(P, work, { from: 'web-slinging', counters: counters, manaSpent: costTotal(parseMana(info.mana)) });
    log('Web-slinging: ' + cardName(card), who(P));
    paint();
    return r;
  }

  /* ============================================================
     19 · Increment
     ============================================================ */
  function incrementInfo(card) { return /\bincrement\b/i.test(txtOf(card)); }
  function incrementManaSpent(card) { return manaValue(card); }
  function triggerIncrement(P, perm, spent) {
    if (!P || !perm || !perm.card || !incrementInfo(perm.card)) return false;
    const s = Number(spent) || 0;
    if (s > pwX(perm) || s > thX(perm)) {
      addCtr(perm, 1);
      log('Increment: ' + nameOfX(perm), who(P));
      return true;
    }
    return false;
  }
  function triggerIncrementForSpell(P, card) {
    if (!P || !P.bf) return 0;
    const spent = incrementManaSpent(card);
    let n = 0;
    P.bf.slice().forEach(x => { if (triggerIncrement(P, x, spent)) n++; });
    return n;
  }

  /* ============================================================
     20 · Storied
     ============================================================ */
  function storiedPermanent(x) {
    if (!x || !x.card) return false;
    const ty = String(x.card.type || '');
    if (/artifact/i.test(ty)) return true;
    if (/legendary/i.test(ty)) return true;
    if (/saga/i.test(ty)) return true;
    return false;
  }
  function storiedCount(P) { return ((P && P.bf) || []).filter(storiedPermanent).length; }
  function hasEnduringStory(P) { return !!(P && P._rest2Storied); }
  function checkStoried(P) {
    if (!P) return false;
    if (P._rest2Storied) return true;
    if (storiedCount(P) >= 3) { P._rest2Storied = true; return true; }
    return false;
  }
  function storiedOn(P) { return checkStoried(P); }

  /* ============================================================
     21 · Escalate
     ============================================================ */
  function escalateInfo(card) {
    const o = txtOf(card);
    const m = o.match(/\bescalate\s+((?:\{[^}]+\})+)/i);
    if (!m) return null;
    const modes = [];
    String(o).replace(/\r/g, '').split('\n').forEach(line => {
      const b = line.match(/^\s*[•·]\s*(.+)$/);
      if (b) modes.push({ text: b[1].trim() });
    });
    return { mana: m[1], modes: modes };
  }
  function escalateAdditional(card, chosen) {
    const info = escalateInfo(card);
    if (!info) return { generic: 0, colors: {} };
    const extra = Math.max(0, (chosen || []).length - 1);
    const out = { generic: 0, colors: {} };
    for (let i = 0; i < extra; i++) {
      const c = parseMana(info.mana);
      out.generic += c.generic;
      Object.keys(c.colors).forEach(k => { out.colors[k] = (out.colors[k] || 0) + c.colors[k]; });
    }
    return out;
  }
  function escalateCostObj(card, chosen) { return addCost(parseMana(card && card.mana), escalateAdditional(card, chosen)); }
  function escalateProxy(card) {
    const o = txtOf(card).split('\n').filter(l => !/^\s*(?:\d+\.\s*)?escalate\b|^\s*[•·]|^\s*choose one or (?:more|both)/i.test(l)).join('\n').trim();
    return Object.assign({}, card, { oracle: o, en: o, oracle_en: o });
  }
  function applyEscalate(P, card, chosen) {
    const info = escalateInfo(card);
    if (!info) return 0;
    let n = 0;
    (chosen || []).forEach(i => {
      const m = info.modes[i];
      if (m && spellEffect(P, m.text, card.name, card)) n++;
    });
    return n;
  }
  function escalateCast(P, card, chosen) {
    const info = card && escalateInfo(card);
    if (!info || !(chosen || []).length) return false;
    const cost = escalateCostObj(card, chosen);
    if (!canPayObj(P, cost) || !payObj(P, cost)) return false;
    if (typeof applySpell === 'function') applySpell(P, Object.assign({}, escalateProxy(card), { oracle: '' }), card.name, false);
    applyEscalate(P, card, chosen);
    return true;
  }

  /* ============================================================
     22 · Tiered
     ============================================================ */
  function tieredInfo(card) {
    const o = txtOf(card);
    if (!/\btiered\b/i.test(o)) return null;
    const modes = [];
    String(o).replace(/\r/g, '').split('\n').forEach(line => {
      const m = line.match(/^\s*[•·]\s*([^—–-]+?)\s*[—–-]\s*((?:\{[^}]+\})+)\s*[—–-]\s*(.+)$/);
      if (m) modes.push({ name: m[1].trim(), cost: m[2], text: m[3].trim() });
    });
    return modes.length ? { modes: modes } : null;
  }
  function tieredCostObj(card, idx) {
    const base = parseMana(card && card.mana);
    const info = tieredInfo(card);
    if (!info || !info.modes[idx]) return base;
    return addCost(base, parseMana(info.modes[idx].cost));
  }
  function tieredProxy(card) {
    const o = txtOf(card).split('\n').filter(l => !/\btiered\b/i.test(l) && !/^\s*[•·]/.test(l)).join('\n').trim();
    return Object.assign({}, card, { oracle: o, en: o, oracle_en: o });
  }
  function applyTiered(P, card, idx) {
    const info = tieredInfo(card);
    if (!info || !info.modes[idx]) return false;
    return !!spellEffect(P, info.modes[idx].text, card.name, card);
  }
  function tieredCast(P, card, idx) {
    const info = card && tieredInfo(card);
    if (!info || !info.modes[idx]) return false;
    const cost = tieredCostObj(card, idx);
    if (!canPayObj(P, cost) || !payObj(P, cost)) return false;
    if (typeof applySpell === 'function') applySpell(P, Object.assign({}, tieredProxy(card), { oracle: '' }), card.name, false);
    applyTiered(P, card, idx);
    return true;
  }

  /* ============================================================
     23 · Paradigm
     ============================================================ */
  function paradigmInfo(card) { return /\bparadigm\b/i.test(txtOf(card)) ? { text: 'paradigm' } : null; }
  function paradigmResolve(P, card) {
    if (!P || !card || !paradigmInfo(card)) return false;
    P._paradigm = P._paradigm || {};
    P._paradigm[low(card.name)] = Object.assign({}, card);
    P.exile = P.exile || [];
    if (!P.exile.some(n => low(n) === low(card.name))) P.exile.push(card.name);
    log('Paradigm: ' + card.name + ' exiliado', who(P));
    return true;
  }
  function paradigmMainPhase(P) {
    if (!P || !P._paradigm) return 0;
    let n = 0;
    Object.keys(P._paradigm).forEach(k => {
      const c = P._paradigm[k];
      if (!c) return;
      const t = txtOf(c).replace(/\bparadigm\b\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
      if (spellEffect(P, t, c.name, c)) n++;
    });
    if (n) log('Paradigm: ' + n + ' copias lanzadas', who(P));
    return n;
  }

  /* ============================================================
     24 · Devour
     ============================================================ */
  function devourInfo(card) {
    const m = txtOf(card).match(/\bdevour(?:\s+([a-z]+))?\s+(\d+)/i);
    if (!m) return null;
    return { permanentType: m[1] ? low(m[1]) : null, multiplier: Number(m[2]) || 0 };
  }
  function devourCandidates(P, perm, info) {
    info = info || devourInfo(perm && perm.card);
    if (!info) return [];
    return ((P && P.bf) || []).filter(x => {
      if (!x || x === perm || !x.card) return false;
      if (info.permanentType === 'land') return !!(x.card.land || /\bland\b/i.test(String(x.card.type || '')));
      if (info.permanentType === 'creature') return isCreature(x);
      return true;
    });
  }
  function devourApply(P, perm, sacrificed) {
    const info = perm && perm.card && devourInfo(perm.card);
    if (!info || !perm) return 0;
    const list = (sacrificed || []).filter(x => x && x !== perm && (P.bf || []).includes(x));
    let total = 0;
    list.forEach(x => {
      const i = P.bf.indexOf(x);
      if (i >= 0) P.bf.splice(i, 1);
      P.gy = P.gy || [];
      P.gy.push(x.card ? x.card.name : x.name);
      total += info.multiplier;
    });
    if (total > 0) addCtr(perm, total);
    log('Devour: ' + total + ' contadores en ' + nameOfX(perm), who(P));
    return total;
  }

  /* ============================================================
     25 · Echo
     ============================================================ */
  function echoInfo(card) {
    const m = txtOf(card).match(/(?:^|\n)\s*echo\s+((?:\{[^}]+\})+)/i);
    return m ? { mana: m[1] } : null;
  }
  function echoCost(card) { const i = echoInfo(card); return i ? parseMana(i.mana) : null; }
  function echoUpkeep(P, perm, pay) {
    const info = perm && perm.card && echoInfo(perm.card);
    if (!info) return false;
    const wantPay = pay == null ? canPayStr(P, info.mana) : !!pay;
    if (wantPay && canPayStr(P, info.mana) && payManaStr(P, info.mana)) {
      log('Echo pagado: ' + nameOfX(perm), who(P));
      return true;
    }
    const i = (P.bf || []).indexOf(perm);
    if (i >= 0) P.bf.splice(i, 1);
    P.gy = P.gy || [];
    P.gy.push(perm.card.name);
    log('Echo no pagado: se sacrifica ' + nameOfX(perm), who(P));
    return false;
  }

  /* ============================================================
     26 · Extort
     ============================================================ */
  function extortInfo(card) { return /\bextort\b/i.test(txtOf(card)) ? { pay: '{W/B}' } : null; }
  function triggerExtort(P, pay) {
    if (!P || !P.bf) return 0;
    const foe = (G && P === G.you) ? G.ai : G.you;
    const perms = P.bf.filter(x => x && x.card && extortInfo(x.card));
    if (!perms.length) return 0;
    if (pay === false) return 0;
    let n = 0;
    perms.forEach(() => {
      if (!canPayStr(P, '{W/B}') || !payManaStr(P, '{W/B}')) return;
      if (foe) foe.life = (foe.life || 0) - 1;
      gainLife(P, 1);
      n++;
    });
    if (n) log('Extort: drenaje ' + n, who(P));
    return n;
  }

  /* ============================================================
     27 · Fading
     ============================================================ */
  function fadingInfo(card) {
    const m = txtOf(card).match(/(?:^|\n)\s*fading\s+(\d+)/i);
    return m ? { n: Number(m[1]) || 0 } : null;
  }
  function fadingEnter(P, perm) {
    const info = perm && perm.card && fadingInfo(perm.card);
    if (!info) return false;
    perm.fade = (perm.fade || 0) + info.n;
    addCtr(perm, info.n);
    return true;
  }
  function fadingUpkeep(P, perm) {
    const info = perm && perm.card && fadingInfo(perm.card);
    if (!info) return false;
    const left = Number(perm.fade != null ? perm.fade : perm.ctr) || 0;
    if (left > 0) {
      perm.fade = left - 1;
      if ((perm.ctr || 0) > 0) addCtr(perm, -1);
      return true;
    }
    const i = (P.bf || []).indexOf(perm);
    if (i >= 0) P.bf.splice(i, 1);
    P.gy = P.gy || [];
    P.gy.push(perm.card.name);
    log('Fading 0: se sacrifica ' + nameOfX(perm), who(P));
    return false;
  }

  /* ============================================================
     28 · Miracle
     ============================================================ */
  function miracleInfo(card) { const m = txtOf(card).match(/\bmiracle\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function noteFirstDraw(P, name) {
    if (!P) return;
    P._rest2FirstDraw = { turn: (G && G.turnNo) || 0, name: name == null ? null : low(name) };
  }
  function canMiracle(P, card) {
    if (!P || !card || !miracleInfo(card)) return false;
    const fd = P._rest2FirstDraw;
    if (!fd) return false;
    if (fd.turn !== ((G && G.turnNo) || 0)) return false;
    if (fd.name != null && low(card.name) !== fd.name) return false;
    return !P._rest2MiracleUsed;
  }
  function miracleCast(P, handIdx) {
    if (!P || !P.hand || handIdx < 0 || P.hand[handIdx] == null) return false;
    const name = P.hand[handIdx];
    const card = cardOfN(name);
    const info = card && miracleInfo(card);
    if (!info || !canMiracle(P, card)) return false;
    if (!canPayStr(P, info.mana) || !payManaStr(P, info.mana)) return false;
    P.hand.splice(handIdx, 1);
    P._rest2MiracleUsed = true;
    const t = txtOf(card).replace(/\bmiracle\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    const r = castCard(P, work, { from: 'miracle', manaSpent: costTotal(parseMana(info.mana)) });
    log('Milagro: ' + cardName(card), who(P));
    paint();
    return r;
  }

  /* ============================================================
     29 · Split second
     ============================================================ */
  function hasSplitSecond(card) {
    if (!card) return false;
    if ((card.kw || []).map(low).indexOf('split second') >= 0) return true;
    return /\bsplit second\b/i.test(txtOf(card));
  }
  function splitSecondActive(stack) {
    return (stack || []).some(it => it && hasSplitSecond(it.card || it));
  }
  function splitSecondLock(card, stack) {
    if (hasSplitSecond(card)) return false;
    return splitSecondActive(stack);
  }
  function canRespond(stack, card) {
    if (splitSecondActive(stack)) {
      if (!card) return false;
      const ty = String(card.type || '').toLowerCase();
      if (/land/.test(ty)) return false;
      if (hasSplitSecond(card)) return true;
      return false;
    }
    return true;
  }

  /* ============================================================
     30 · Sunburst
     ============================================================ */
  function sunburstInfo(card) { return /\bsunburst\b/i.test(txtOf(card)); }
  function sunburstColors(mana) {
    const c = parseMana(typeof mana === 'string' ? mana : '');
    if (typeof mana === 'string') return Object.keys(c.colors).length;
    return Object.keys(mana || {}).length;
  }
  function sunburstCount(mana) {
    if (Array.isArray(mana)) return new Set(mana.filter(Boolean)).size;
    if (typeof mana === 'string') return sunburstColors(mana);
    if (mana && typeof mana === 'object') return Object.keys(mana).filter(k => Number(mana[k]) > 0).length;
    return 0;
  }
  function sunburstApply(P, perm, mana) {
    if (!perm || !perm.card || !sunburstInfo(perm.card)) return 0;
    const n = sunburstCount(mana);
    if (n > 0) {
      perm.charge = (perm.charge || 0) + n;
      addCtr(perm, n);
    }
    return n;
  }

  /* ============================================================
     31 · Undaunted
     ============================================================ */
  function undauntedInfo(card) { return /\bundaunted\s*\(/i.test(txtOf(card)) ? { perOpponent: 1 } : null; }
  function undauntedDiscount(card, opponents) {
    const c = parseMana(card && card.mana);
    if (!undauntedInfo(card)) return c;
    c.generic = Math.max(0, c.generic - Math.max(0, Number(opponents) || 0));
    return c;
  }
  function undauntedCostOf(card, opponents) {
    if (!undauntedInfo(card)) return null;
    return undauntedDiscount(card, opponents);
  }

  /* ============================================================
     32 · Warp
     ============================================================ */
  function warpInfo(card) { const m = txtOf(card).match(/\bwarp\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function warpCost(card) { const i = warpInfo(card); return i ? parseMana(i.mana) : null; }
  function warpCast(P, handIdx) {
    if (!P || !P.hand || handIdx < 0 || P.hand[handIdx] == null) return false;
    const name = P.hand[handIdx];
    const card = cardOfN(name);
    const info = card && warpInfo(card);
    if (!info || !canPayStr(P, info.mana)) return false;
    if (!payManaStr(P, info.mana)) return false;
    P.hand.splice(handIdx, 1);
    const t = txtOf(card).replace(/\bwarp\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    const perm = castCard(P, work, { from: 'warp', manaSpent: costTotal(parseMana(info.mana)) });
    if (perm && perm.card) {
      perm._rest2Warp = true;
      perm._rest2WarpTurn = (G && G.turnNo) || 0;
    }
    log('Warp: ' + cardName(card), who(P));
    paint();
    return perm;
  }
  function warpExile(P, perm) {
    if (!P || !perm || !(P.bf || []).includes(perm)) return false;
    const i = P.bf.indexOf(perm);
    P.bf.splice(i, 1);
    P.exile = P.exile || [];
    const nm = perm.card ? perm.card.name : perm.name;
    P.exile.push(nm);
    P._warped = P._warped || {};
    P._warped[low(nm)] = { name: nm, turn: (G && G.turnNo) || 0 };
    return true;
  }
  function warpCastFromExile(P, name) {
    if (!P || !P._warped) return false;
    const rec = P._warped[low(name)];
    if (!rec) return false;
    const turn = (G && G.turnNo) || 0;
    if (rec.turn && turn && turn <= rec.turn) return false;
    const card = cardOfN(name) || rec.card;
    if (!card) return false;
    const cost = parseMana(card.mana);
    if (!canPayObj(P, cost) || !payObj(P, cost)) return false;
    if (!removeFrom(P.exile || [], name)) return false;
    delete P._warped[low(name)];
    const t = txtOf(card).replace(/\bwarp\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    const r = castCard(P, work, { from: 'warp-exile' });
    log('Warp desde el destierro: ' + name, who(P));
    paint();
    return r;
  }

  /* ============================================================
     33 · Sneak
     ============================================================ */
  function sneakInfo(card) { const m = txtOf(card).match(/\bsneak\s+((?:\{[^}]+\})+)/i); return m ? { mana: m[1] } : null; }
  function sneakCost(card) { const i = sneakInfo(card); return i ? parseMana(i.mana) : null; }
  function sneakCandidates(P, attackers, blockedIds) {
    const blocked = {};
    (blockedIds || []).forEach(id => { blocked[String(id)] = true; });
    return (attackers || []).filter(x => x && (P.bf || []).includes(x) && !blocked[String(x.id)]);
  }
  function sneakCast(P, handIdx, attackerPerm) {
    if (!P || !P.hand || handIdx < 0 || P.hand[handIdx] == null || !attackerPerm) return false;
    const name = P.hand[handIdx];
    const card = cardOfN(name);
    const info = card && sneakInfo(card);
    if (!info || !(P.bf || []).includes(attackerPerm)) return false;
    if (!canPayStr(P, info.mana) || !payManaStr(P, info.mana)) return false;
    const bi = P.bf.indexOf(attackerPerm);
    P.bf.splice(bi, 1);
    P.hand = P.hand || [];
    P.hand.push(attackerPerm.card ? attackerPerm.card.name : attackerPerm.name);
    P.hand.splice(P.hand.indexOf(name), 1);
    const t = txtOf(card).replace(/\bsneak\s+(?:\{[^}]+\})+\s*\([^)]*\)\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
    const work = Object.assign({}, card, { oracle: t, en: t, oracle_en: t });
    const r = castCard(P, work, { from: 'sneak', tapped: true, manaSpent: costTotal(parseMana(info.mana)) });
    if (r && r.card) r._rest2Sneaking = true;
    log('Sneak: ' + cardName(card), who(P));
    paint();
    return r;
  }

  /* ============================================================
     34 · Firebending
     ============================================================ */
  function firebendingInfo(card) { const m = txtOf(card).match(/\bfirebending\s+(\d+)/i); return m ? { n: Number(m[1]) || 0 } : null; }
  function firebendAttack(P, perm) {
    const info = perm && perm.card && firebendingInfo(perm.card);
    if (!info) return 0;
    P._rest2FireMana = P._rest2FireMana || {};
    const cur = Number(P._rest2FireMana.R) || 0;
    if ((P._rest2FireTurn !== ((G && G.turnNo) || 0))) { P._rest2FireTurn = (G && G.turnNo) || 0; }
    P._rest2FireMana.R = cur + info.n;
    log('Firebending ' + info.n + ': +' + info.n + ' {R} hasta fin de combate', who(P));
    return info.n;
  }
  function firebendingMana(P) { return Number(P && P._rest2FireMana && P._rest2FireMana.R) || 0; }
  function clearFirebendingMana(P) { if (P) P._rest2FireMana = { R: 0 }; }

  /* ============================================================
     Integración con el motor
     ============================================================ */
  const costBase = (typeof costOf === 'function') ? costOf : null;
  if (costBase) {
    costOf = function (card) {
      let c = costBase.apply(this, arguments);
      try {
        if (!card) return c;
        const nm = low(card.name);
        const turn = (G && G.turnNo) || 0;
        const active = x => x && x.turn === turn && x.P && x.name === nm;
        /* Surge */
        const su = G._rest2Surge;
        if (active(su)) {
          const info = surgeInfo(card);
          if (info) { const sc = parseMana(info.mana); c.generic = sc.generic; c.colors = sc.colors; c.raw = info.mana; return c; }
        }
        /* Blitz */
        const bl = G._rest2Blitz;
        if (active(bl)) {
          const info = blitzInfo(card);
          if (info) { const bc = parseMana(info.mana); c.generic = bc.generic; c.colors = bc.colors; c.raw = info.mana; return c; }
        }
        /* Awaken */
        const aw = G._rest2Awaken;
        if (active(aw)) {
          const info = awakenInfo(card);
          if (info) { const ac = parseMana(info.mana); c.generic = ac.generic; c.colors = ac.colors; c.raw = info.mana; return c; }
        }
        /* Spree */
        const sp = G._rest2Spree;
        if (active(sp)) {
          const add = spreeAdditional(card, sp.chosen);
          c.generic = (Number(c.generic) || 0) + add.generic;
          Object.keys(add.colors).forEach(k => { c.colors[k] = (c.colors[k] || 0) + add.colors[k]; });
        }
        /* Tiered */
        const ti = G._rest2Tiered;
        if (active(ti)) {
          const info = tieredInfo(card);
          const idx = ti.chosen && ti.chosen[0];
          if (info && info.modes[idx]) {
            const add = parseMana(info.modes[idx].cost);
            c.generic = (Number(c.generic) || 0) + add.generic;
            Object.keys(add.colors).forEach(k => { c.colors[k] = (c.colors[k] || 0) + add.colors[k]; });
          }
        }
        /* Escalate */
        const es = G._rest2Escalate;
        if (active(es)) {
          const add = escalateAdditional(card, es.chosen);
          c.generic = (Number(c.generic) || 0) + add.generic;
          Object.keys(add.colors).forEach(k => { c.colors[k] = (c.colors[k] || 0) + add.colors[k]; });
        }
        /* Improvise */
        const im = G._rest2Improvise;
        if (active(im)) {
          const d = Math.max(0, Number(im.discount) || 0);
          c.generic = Math.max(0, (Number(c.generic) || 0) - d);
        }
        /* Foretell */
        const ft = G._rest2Foretell;
        if (active(ft)) {
          const info = foretellInfo(card);
          if (info) { const fc = parseMana(info.mana); c.generic = fc.generic; c.colors = fc.colors; c.raw = info.mana; return c; }
        }
      } catch (e) {}
      return c;
    };
  }

  function openSpreeSelect(P, card, idx, asCommander) {
    const info = spreeInfo(card);
    if (!info || typeof window === 'undefined' || !window.SELECT || !window.SELECT.open) return false;
    const options = info.modes.map((m, i) => ({
      id: i, label: m.text.length > 70 ? m.text.slice(0, 67) + '…' : m.text,
      sub: (card.name || '') + ' · ' + m.cost, tag: 'mode', side: 'mine', value: -i, cost: m.cost
    }));
    const run = chosen => {
      G._rest2Ready = { P: P, idx: idx, turn: (G && G.turnNo) || 0, kind: 'spree' };
      G._rest2Spree = { P: P, name: low(card.name), chosen: chosen, turn: (G && G.turnNo) || 0 };
      try { return playFromHand(P, idx, asCommander); }
      finally { G._rest2Spree = null; G._rest2Ready = null; }
    };
    window.SELECT.open({
      title: T('r2.spree', { c: card.name || '' }),
      sub: T('r2.spreeSub'),
      options: options, min: 1, max: options.length,
      onPick: (ids, sel) => run((sel || []).map(o => o.id)),
      onSkip: () => {}
    });
    return true;
  }
  function pickSpreeAuto(P, card) {
    const info = spreeInfo(card);
    if (!info) return [];
    let chosen = info.modes.map((m, i) => i);
    while (chosen.length > 1) {
      if (canPayObj(P, spreeCostObj(card, chosen))) break;
      chosen.pop();
    }
    if (!chosen.length) chosen = [0];
    return chosen;
  }
  function openTieredSelect(P, card, idx, asCommander) {
    const info = tieredInfo(card);
    if (!info || typeof window === 'undefined' || !window.SELECT || !window.SELECT.open) return false;
    const options = info.modes.map((m, i) => ({ id: i, label: m.name + ' · ' + m.cost, sub: m.text.slice(0, 80), tag: 'mode', side: 'mine', value: -i }));
    const run = choose => {
      const turn = (G && G.turnNo) || 0;
      G._rest2Ready = { P: P, idx: idx, turn: turn, kind: 'tiered' };
      G._rest2Tiered = { P: P, name: low(card.name), chosen: [choose], turn: turn };
      try { return playFromHand(P, idx, asCommander); }
      finally { G._rest2Tiered = null; G._rest2Ready = null; }
    };
    window.SELECT.open({
      title: T('r2.tiered', { c: card.name || '' }), sub: T('r2.tieredSub'),
      options: options, min: 1, max: 1,
      onPick: (ids, sel) => run(sel && sel[0] ? sel[0].id : 0),
      onSkip: () => {}
    });
    return true;
  }
  function pickTieredAuto(P, card) {
    const info = tieredInfo(card);
    if (!info) return 0;
    let best = 0;
    info.modes.forEach((m, i) => { if (canPayObj(P, tieredCostObj(card, i))) best = i; });
    return best;
  }
  function openEscalateSelect(P, card, idx, asCommander) {
    const info = escalateInfo(card);
    if (!info || !info.modes.length || typeof window === 'undefined' || !window.SELECT || !window.SELECT.open) return false;
    const options = info.modes.map((m, i) => ({ id: i, label: m.text.length > 70 ? m.text.slice(0, 67) + '…' : m.text, sub: card.name || '', tag: 'mode', side: 'mine', value: -i }));
    const run = chosen => {
      const turn = (G && G.turnNo) || 0;
      G._rest2Ready = { P: P, idx: idx, turn: turn, kind: 'escalate' };
      G._rest2Escalate = { P: P, name: low(card.name), chosen: chosen, turn: turn };
      try { return playFromHand(P, idx, asCommander); }
      finally { G._rest2Escalate = null; G._rest2Ready = null; }
    };
    window.SELECT.open({
      title: T('r2.escalate', { c: card.name || '' }),
      sub: T('r2.escalateSub', { e: info.mana }),
      options: options, min: 1, max: options.length,
      onPick: (ids, sel) => run((sel || []).map(o => o.id)),
      onSkip: () => {}
    });
    return true;
  }
  function pickEscalateAuto(P, card) {
    const info = escalateInfo(card);
    if (!info) return [];
    let chosen = info.modes.map((m, i) => i);
    while (chosen.length > 1) {
      if (canPayObj(P, escalateCostObj(card, chosen))) break;
      chosen.pop();
    }
    if (!chosen.length) chosen = [0];
    return chosen;
  }

  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      let card = null;
      try {
        if (P && !asCommander && idx >= 0 && P.hand && P.hand[idx] != null) card = cardOfN(P.hand[idx]);
        if (P && card && !card.land) {
          const turn = (G && G.turnNo) || 0;
          const ready = G._rest2Ready;
          const isReady = kind => ready && ready.P === P && ready.idx === idx && ready.turn === turn && ready.kind === kind;
          const canAsk = typeof window !== 'undefined' && window.SELECT && window.SELECT.available && window.SELECT.available() && window.SELECT.human(P);
          /* Spree */
          if (spreeInfo(card) && !isReady('spree')) {
            if (canAsk && openSpreeSelect(P, card, idx, asCommander)) return true;
            const chosen = pickSpreeAuto(P, card);
            G._rest2Spree = { P: P, name: low(card.name), chosen: chosen, turn: turn };
            try { return playBase.apply(this, arguments); } finally { G._rest2Spree = null; }
          }
          /* Tiered */
          if (tieredInfo(card) && !isReady('tiered')) {
            if (canAsk && openTieredSelect(P, card, idx, asCommander)) return true;
            const chosen = pickTieredAuto(P, card);
            G._rest2Tiered = { P: P, name: low(card.name), chosen: [chosen], turn: turn };
            try { return playBase.apply(this, arguments); } finally { G._rest2Tiered = null; }
          }
          /* Escalate */
          if (escalateInfo(card) && !isReady('escalate')) {
            if (canAsk && openEscalateSelect(P, card, idx, asCommander)) return true;
            const chosen = pickEscalateAuto(P, card);
            G._rest2Escalate = { P: P, name: low(card.name), chosen: chosen, turn: turn };
            try { return playBase.apply(this, arguments); } finally { G._rest2Escalate = null; }
          }
          /* Surge */
          if (surgeInfo(card) && surgeOK(P)) {
            const sc = surgeCost(card);
            const normal = parseMana(card.mana);
            if (costTotal(sc) <= costTotal(normal)) {
              G._rest2Surge = { P: P, name: low(card.name), turn: turn };
              try { return playBase.apply(this, arguments); } finally { G._rest2Surge = null; }
            }
          }
          /* Improvise */
          if (withImprovise(card) && !isReady('improvise') && costBase) {
            const baseCost = costBase(card);
            if (!canPayObj(P, baseCost)) {
              const arts = improviseArtifacts(P, null);
              let k = 0;
              while (k < arts.length && !canPayObj(P, improviseCostOf(card, k + 1))) k++;
              if (k < arts.length && canPayObj(P, improviseCostOf(card, k + 1))) {
                const tapped = tapArtifactsForImprovise(P, k + 1, null);
                G._rest2Improvise = { P: P, name: low(card.name), turn: turn, discount: tapped.length };
                let ok = false;
                try { ok = playBase.apply(this, arguments); } finally { G._rest2Improvise = null; }
                if (!ok) tapped.forEach(x => { x.tapped = false; });
                return ok;
              }
            }
          }
          /* Blitz automático para IA/piloto */
          if (blitzInfo(card) && !isReady('blitz') && (P !== G.you || G.auto)) {
            const bc = blitzCost(card);
            if (canPayObj(P, bc)) {
              G._rest2Blitz = { P: P, name: low(card.name), turn: turn };
              let ok = false;
              try { ok = playBase.apply(this, arguments); } finally { G._rest2Blitz = null; }
              if (ok) {
                const perm = (P.bf || []).slice().reverse().find(x => x && x.card && low(x.card.name) === low(card.name));
                if (perm) markBlitz(P, perm);
              }
              return ok;
            }
          }
        }
      } catch (e) {}
      return playBase.apply(this, arguments);
    };
  }

  const aplBase = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    const o = card ? txtOf(card) : '';
    if (card && !quiet && !card.land) {
      try { noteSpellCast(P); } catch (e) {}
      try { triggerIncrementForSpell(P, card); } catch (e) {}
      try { triggerExtort(P, true); } catch (e) {}
    }
    let res;
    try {
      /* Spree: resolver los modos elegidos y no la carta entera */
      if (card && spreeInfo(card)) {
        const info = spreeInfo(card);
        const st = G._rest2Spree;
        const chosen = (st && st.P === P && st.name === low(card.name) && st.turn === ((G && G.turnNo) || 0))
          ? st.chosen : info.modes.map((m, i) => i);
        const proxy = spreeProxy(card, chosen);
        res = aplBase.call(this, P, proxy, srcName, quiet);
        let n = 0;
        (chosen || []).forEach(i => {
          const m = info.modes[i];
          if (m && aplBase.call(this, P, Object.assign({}, card, { oracle: m.text, en: m.text, oracle_en: m.text, type: '', creature: false, land: false }), srcName, true)) n++;
        });
        return n > 0 || res;
      }
      /* Tiered */
      if (card && tieredInfo(card)) {
        const info = tieredInfo(card);
        const tt = G._rest2Tiered;
        const idx = (tt && tt.P === P && tt.name === low(card.name) && tt.turn === ((G && G.turnNo) || 0) && tt.chosen && tt.chosen.length) ? tt.chosen[0] : 0;
        const proxy = tieredProxy(card);
        res = aplBase.call(this, P, proxy, srcName, quiet);
        const m = info.modes[idx];
        let n = 0;
        if (m && aplBase.call(this, P, Object.assign({}, card, { oracle: m.text, en: m.text, oracle_en: m.text, type: '', creature: false, land: false }), srcName, true)) n++;
        return !!n;
      }
      /* Escalate */
      if (card && escalateInfo(card)) {
        const info = escalateInfo(card);
        const es = G._rest2Escalate;
        const chosen = (es && es.P === P && es.name === low(card.name) && es.turn === ((G && G.turnNo) || 0))
          ? es.chosen : info.modes.map((m, i) => i);
        const proxy = escalateProxy(card);
        res = aplBase.call(this, P, proxy, srcName, quiet);
        let n = 0;
        (chosen || []).forEach(i => {
          const m = info.modes[i];
          if (m && aplBase.call(this, P, Object.assign({}, card, { oracle: m.text, en: m.text, oracle_en: m.text, type: '', creature: false, land: false }), srcName, true)) n++;
        });
        return n > 0 || res;
      }
      res = aplBase.apply(this, arguments);
    } finally {
      try {
        if (card && paradigmInfo(card) && !quiet) paradigmResolve(P, card);
      } catch (e) {}
    }
    return res;
  };

  if (typeof applyTrigger === 'function') {
    const trigBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      let r = trigBase.apply(this, arguments);
      try {
        if (P && perm && perm.card) {
          if (kind === 'etb') {
            if (backupInfo(perm.card)) { autoBackup(P, perm); r = (r || 0) + 1; }
            if (jobSelectInfo(perm.card)) { applyJobSelect(P, perm); r = (r || 0) + 1; }
            if (sunburstInfo(perm.card) && G._rest2SunburstMana != null) { sunburstApply(P, perm, G._rest2SunburstMana); G._rest2SunburstMana = null; }
            if (fadingInfo(perm.card)) fadingEnter(P, perm);
          }
          if (kind === 'attack') {
            if (firebendingInfo(perm.card)) r = (r || 0) + firebendAttack(P, perm);
          }
        }
      } catch (e) {}
      return r;
    };
  }

  function upkeepRest2(P) {
    if (!P || !P.bf) return;
    try {
      P.bf.slice().forEach(x => {
        if (!x || !x.card) return;
        if (fadingInfo(x.card)) fadingUpkeep(P, x);
      });
    } catch (e) {}
  }
  if (typeof window !== 'undefined' && typeof window.upkeepTriggers === 'function' && !window.upkeepTriggers.__rest2) {
    const ub = window.upkeepTriggers;
    const wu = function (P) { const r = ub.apply(this, arguments); try { upkeepRest2(P); } catch (e) {} return r; };
    wu.__rest2 = true;
    window.upkeepTriggers = wu;
  }

  function endTurnRest2(P) {
    try {
      /* Blitz: sacrificar al final del turno */
      (P && P.bf || []).slice().forEach(x => {
        if (x && x._rest2Blitz) {
          const i = P.bf.indexOf(x);
          if (i >= 0) P.bf.splice(i, 1);
          P.gy = P.gy || [];
          P.gy.push(x.card ? x.card.name : x.name);
          log('Blitz: se sacrifica ' + nameOfX(x), who(P));
          if (x.card && /when this creature dies, draw a card/i.test(txtOf(x.card))) drawN(P, 1);
        }
        /* Warp: exiliar al final del turno siguiente */
        if (x && x._rest2Warp) {
          const turn = (G && G.turnNo) || 0;
          if (!x._rest2WarpTurn || turn > x._rest2WarpTurn) warpExile(P, x);
        }
        /* restaurar texto temporal (backup, blitz) */
        if (x && x._rest2OrigOracle) {
          const t = x._rest2OrigOracle;
          x.card = Object.assign({}, x.card, { oracle: t, en: t, oracle_en: t });
          x._rest2OrigOracle = null;
          x._rest2BackupText = null;
        }
      });
      clearFirebendingMana(P);
    } catch (e) {}
  }
  if (typeof window !== 'undefined') {
    (window.END_TURN_HOOKS = window.END_TURN_HOOKS || []).push(P => {
      endTurnRest2(P);
      endTurnRest2((P === G.you) ? G.ai : G.you);
    });
  }

  /* condición: storied */
  function rest2CondOk(P, s) {
    const raw = low(s || '').replace(/^if\s+/, '').trim();
    if (/^you have an enduring story/.test(raw)) return hasEnduringStory(P) || checkStoried(P);
    if (/^you don'?t have an enduring story/.test(raw)) return !(hasEnduringStory(P) || checkStoried(P));
    if (/^there are three or more artifacts, legendaries, and\/or sagas/.test(raw)) return storiedCount(P) >= 3;
    return null;
  }
  if (typeof window !== 'undefined' && typeof window.condOk === 'function') {
    const cb = window.condOk;
    window.condOk = function (P, text) {
      try { const r = rest2CondOk(P, text); if (r === true || r === false) return r; } catch (e) {}
      return cb.apply(this, arguments);
    };
  }

  /* gancho de descarte para Mayhem */
  if (typeof discardOne === 'function' && !discardOne.__rest2) {
    const db = discardOne;
    const wd = function (P) {
      const nm = db.apply(this, arguments);
      try { if (P && nm) noteDiscard(P, nm); } catch (e) {}
      return nm;
    };
    wd.__rest2 = true;
    discardOne = wd;
  }

  /* API para pruebas */
  if (typeof window !== 'undefined') {
    window.REST2 = {
      version: VERSION,
      parseMana, addCost, costTotal, manaValue,
      foretellInfo, foretellCostOf, canForetell, doForetell, isForetold, castForetold,
      splitFaceList, aftermathInfo, aftermathCast,
      spreeInfo, spreeAdditional, spreeCostObj, applySpree, spreeCast,
      backupInfo, backupGrantedKeywords, applyBackup, backupCandidates, autoBackup,
      craftInfo, craftMaterials, canCraft, doCraft,
      withImprovise, improviseArtifacts, improviseCostOf, improviseDiscount, tapArtifactsForImprovise, commitImprovise,
      embalmInfo, eternalizeInfo, doEmbalm, doEternalize, tokenCopyPerm,
      awakenInfo, awakenCost, awakenLandCandidates, doAwaken, awakenCast,
      jobSelectInfo, applyJobSelect,
      mayhemInfo, noteDiscard, mayhemOK, mayhemCast,
      blitzInfo, blitzCost, markBlitz, blitzCast,
      surgeInfo, surgeOK, surgeCost, noteSpellCast,
      beamMeUpInfo, beamMeUpCandidates, beamMeUpCast,
      emergeInfo, emergeCostFor, emergeCandidates, emergeCast,
      harmonizeInfo, harmonizeCostFor, harmonizeCast,
      companionInfo, companionDeckOk, companionPay,
      webSlingingInfo, webSlingingCandidates, webSlingingCast,
      incrementInfo, triggerIncrement, triggerIncrementForSpell,
      storiedPermanent, storiedCount, hasEnduringStory, checkStoried, storiedOn,
      escalateInfo, escalateAdditional, escalateCostObj, applyEscalate, escalateCast,
      tieredInfo, tieredCostObj, applyTiered, tieredCast,
      paradigmInfo, paradigmResolve, paradigmMainPhase,
      devourInfo, devourCandidates, devourApply,
      echoInfo, echoCost, echoUpkeep,
      extortInfo, triggerExtort,
      fadingInfo, fadingEnter, fadingUpkeep,
      miracleInfo, noteFirstDraw, canMiracle, miracleCast,
      hasSplitSecond, splitSecondActive, splitSecondLock, canRespond,
      sunburstInfo, sunburstCount, sunburstColors, sunburstApply,
      undauntedInfo, undauntedDiscount, undauntedCostOf,
      warpInfo, warpCost, warpCast, warpExile, warpCastFromExile,
      sneakInfo, sneakCost, sneakCandidates, sneakCast,
      firebendingInfo, firebendAttack, firebendingMana, clearFirebendingMana,
      rest2CondOk, upkeepRest2, endTurnRest2,
      applySpell: applySpell,
      applyTrigger: (typeof applyTrigger === 'function' ? applyTrigger : null),
      playFromHand: (typeof playFromHand === 'function' ? playFromHand : null),
      costOf: (typeof costOf === 'function' ? costOf : null)
    };
  }
})();
