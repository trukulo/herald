/* ============================================================
   battle-test · partidas IA contra IA dentro del diseño de mazos

   Vive en la pestaña Mazos, debajo del análisis del sobre. Juega LAS 10 PAREJAS
   de la colección abierta (con cambios sin guardar) contra parejas al azar de
   otras colecciones guardadas. No hay que elegir mazo: se prueban todos.

   Cede el hilo entre turnos y entre partidas, así el editor sigue respondiendo
   mientras corre. Se puede cancelar.

   Resultados por firma de la colección (cartas + set). Si cambias una carta, la
   firma cambia, el panel avisa y guarda el resultado anterior para comparar.

   Consola:  await __battleTest.run({per:10})
   ============================================================ */
(function () {
  'use strict';

  const COLORS = ['W', 'U', 'B', 'R', 'G'];
  const _btLang = () => String((typeof LANG !== 'undefined' ? LANG : (document.documentElement.lang || 'es'))).slice(0,2);
  const _bt = (es, en, fr) => { const l=_btLang(); return l==='fr' ? fr : (l==='es' ? es : en); };
  const PAIRS = [];
  for (let i = 0; i < COLORS.length; i++) for (let j = i + 1; j < COLORS.length; j++) PAIRS.push([COLORS[i], COLORS[j]]);
  const TURN_LIMIT = 40;
  const GAME_MS = 6000;   /* tope por partida: una partida normal dura 30-80 ms */
  const STORE_KEY = 'heraldo:battle:v3';
  /* resultados de la versión anterior: daban la victoria al que perdía, así que
     se borran al cargar (no se pueden corregir uno a uno). */
  const LEGACY_KEYS = ['heraldo:battle:v2'];
  const HERALD_KEY = 'heraldo:battle:heralds';
  const MAX_DECKS = 40;

  const g = () => (typeof G !== 'undefined' ? G : null);
  const cardOf = n => { try { return typeof cardOfSafe === 'function' ? cardOfSafe(n) : null; } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tick = () => new Promise(r => setTimeout(r, 0));

  /* Cede el hilo solo si se han gastado 12 ms de trabajo: así la página responde
     y no se pierde tiempo en cada turno.
     El navegador frena `setTimeout` a 1 s por llamada en pestañas de fondo (y a
     veces también tapadas), y una tanda con un turno por espera tardaba minutos.
     Siempre se usa un canal de mensajes, que no se frena. */
  const chan = (typeof MessageChannel === 'function') ? new MessageChannel() : null;
  const waiters = [];
  if (chan) chan.port1.onmessage = () => { const r = waiters.shift(); if (r) r(); };
  const fastTick = () => chan ? new Promise(r => { waiters.push(r); chan.port2.postMessage(0); }) : tick();

  let lastBreathe = 0;
  async function breathe() {
    /* headless simulator: no yield. Yielding lets page timers (setInterval watchdogs,
       polls) run in the middle of a game; in the browser they only make the page
       responsive, so the simulation runs as one task and stays deterministic. */
    if (window.__simNoYield) return;
    if (Date.now() - lastBreathe < 12) return;
    lastBreathe = Date.now();
    await fastTick();
  }

  function hash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  /* ---------- registro ---------- */

  function emptyStore() { return { v: 3, decks: {} }; }
  function loadStore() {
    try {
      LEGACY_KEYS.forEach(k => localStorage.removeItem(k));
      const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (s && s.v === 3 && s.decks) return s;
    } catch (e) {}
    return emptyStore();
  }
  function saveStore(s) {
    const keys = Object.keys(s.decks);
    if (keys.length > MAX_DECKS) keys.sort((a, b) => (s.decks[a].updated || 0) - (s.decks[b].updated || 0))
      .slice(0, keys.length - MAX_DECKS).forEach(k => { delete s.decks[k]; });
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) {}
  }
  function clearStore() {
    try { localStorage.removeItem(STORE_KEY); LEGACY_KEYS.forEach(k => localStorage.removeItem(k)); } catch (e) {}
  }

  /* la elección de heraldo de cada pareja se queda entre visitas; el nombre se
     valida contra la colección abierta, así un heraldo de otra colección no vale */
  function loadHeralds() {
    const out = {};
    try {
      const s = JSON.parse(localStorage.getItem(HERALD_KEY) || 'null');
      if (s && typeof s === 'object') Object.keys(s).forEach(k => {
        const c = s[k];
        if (!c || typeof c !== 'object') return;
        const mode = c.mode === 'random' || c.mode === 'manual' ? c.mode : 'auto';
        out[k] = { mode, name: typeof c.name === 'string' ? c.name : '' };
      });
    } catch (e) {}
    return out;
  }
  function saveHeralds() {
    try { localStorage.setItem(HERALD_KEY, JSON.stringify(UI.heralds)); } catch (e) {}
  }

  const blankRow = () => ({ games: 0, wins: 0, losses: 0, draws: 0, turns: 0, life: 0, cmd: 0, errors: 0, bad: 0, lands5: 0, firstCmd: 0, cmdNever: 0 });

  /* ---------- cartas ---------- */

  const typeText = c => String((c && (c.type || c.typeline)) || '');

  /* heraldo: solo criaturas. Una tierra nunca vale, aunque el dato traiga la marca. */
  function isBeast(c) {
    if (!c) return false;
    if (isLandCard(c)) return false;
    if (/\bcreature\b/i.test(typeText(c))) return true;
    return c.creature === true && !/\bland\b/i.test(typeText(c));
  }

  const beastsOf = cards => (cards || []).filter(n => isBeast(cardOf(n)));

  function pickHerald(cards) {
    let best = null, bestScore = -1;
    beastsOf(cards).forEach(n => {
      const c = cardOf(n);
      const score = (c.cmc || 0) * 2 + (c.pow || 0) + (c.tou || 0) + (String(c.oracle || '').length > 40 ? 3 : 0);
      if (score > bestScore) { bestScore = score; best = n; }
    });
    return best;   /* sin criaturas no hay heraldo; no se usa una tierra */
  }

  function deckOf(cards, herald, pair, set) {
    const cap = herald || pickHerald(cards);
    return {
      id: 'sim_' + pair.join('') + '_' + hash(cards.join(',')).slice(0, 5),
      name: 'Heraldo ' + pair.join('') + (cap ? ' · ' + cap : ''),
      cards: cards.slice(), captain: cap, commander: cap,
      identity: pair.slice(), sets: String(set || 'fdn').toUpperCase(),
      source: 'fdn', basicArt: {}, basicArtLang: '',
    };
  }

  function collectionSig(cur, heralds) {
    const h = heralds ? Object.keys(heralds).sort().map(k => k + '=' + heralds[k]).join(',') : '';
    return 'c1:' + hash(String(cur.set || '') + '|' + COLORS.map(c => (cur.packs[c] || []).slice().sort().join(',')).join('//') + '|' + h);
  }

  /* ---------- partida (sin pintar) ---------- */

  let CTX = { errors: 0 };

  function resetGame(A, B) {
    const s = g();
    s.you = A; s.ai = B; s.seats = [A, B]; s.alive = [true, true]; s.mode = 'duel'; s.active = 0;
    s.turn = 'you'; s.turnNo = 1; s.phase = 'main1'; s.log = []; s.over = false; s.busy = false;
    s.auto = true; s.selected = new Set(); s.diff = 'normal';
    s._heraldHidden = false; s._skipFirstDraw = 0; s._diedTurn = false; s._attacked = false; s._leftBattlefieldThisTurn = false;
    s.stack = []; s._stackAiPassed = false; s._stackYouPassed = false; s._flashDone = false;
    s._seenBf = new Set(); s._handCount = 0; s._simWinner = null;
  }

  function mulliganFor(P) {
    const s = g(), was = s.ai;
    s.ai = P;
    try { if (typeof aiMulligan === 'function') aiMulligan(); } catch (e) {}
    s.ai = was;
  }

  function isLandCard(c) {
    const d = (c && typeof c === 'object') ? c : cardOf(c);
    if (!d) return false;
    const tp = typeof d.type === 'string' ? d.type : (typeof d.typeline === 'string' ? d.typeline : '');
    return d.land === true || /\bland\b/i.test(tp);
  }

  function simCombat(P, D) {
    const can = (P.bf || []).filter(x => isCreature(x) && !x.tapped && !x.summoning && !hasKw(x, 'defender'));
    if (!can.length) return;
    /* ninjutsu de la IA: cambia su peor atacante por un ninja de la mano */
    try { if (window.NINJUTSU && typeof window.NINJUTSU.aiAttack === 'function') window.NINJUTSU.aiAttack(P, can); } catch (e) {}
    can.forEach(a => { try { applyTrigger(P, a, 'attack'); } catch (e) {} });
    let blocks = {};
    try { if (typeof aiBlocks === 'function') blocks = aiBlocks(can.slice(), D, P) || {}; } catch (e) { blocks = {}; }
    resolveCombat(P, D, can.slice(), blocks);
  }

  /* el motor puede atascarse con tableros grandes: se corta en seco en cuanto pasa el tope */
  function expired(st, s) {
    if (!st.deadline || Date.now() < st.deadline) return false;
    st.expired = true;
    if (s && !s.over) s.over = true;
    return true;
  }

  /* Marca el inicio de cada paso cuando se pide una traza (`window.__simTrace`
     es un array). Sin traza no cuesta nada: no hay objeto que crear. */
  function mark(step) {
    const tr = (typeof window !== 'undefined') && window.__simTrace;
    if (tr) tr.push({ turn: CTX.turn || 0, step: step, t: Date.now() });
  }

  async function simTurn(P, D, st) {
    const s = g();
    CTX.turn = st.turns;
    if (expired(st, s)) return;
    mark('turn');
    try { untapAll(P); } catch (e) {}
    mark('untap');
    try { upkeepTriggers(P); } catch (e) {}
    try {
      /* regla del formato: el jugador que empieza (asiento 0) no roba en su primer turno */
      const sa = s.seats || [s.you, s.ai];
      const si = sa.indexOf(P);
      if (s._skipFirstDraw === si) { s._skipFirstDraw = null; }
      else { draw(P, 1); }
    } catch (e) {}
    if (s.over) return;
    mark('draw');
    /* sagas y planeswalkers: se siembran y avanzan sin depender de renderBoard */
    try { if (window.SAGA_PW) { window.SAGA_PW.seed(); window.SAGA_PW.tick(); } } catch (e) {}
    let lands = 0;
    try { if (aiPlayLand(P)) lands = 1; } catch (e) {}
    mark('land');
    try { await aiCast(P, 20); } catch (e) { CTX.errors++; }
    try { if (window.SAGA_PW) window.SAGA_PW.seed(); } catch (e) {}
    mark('cast');
    if (s.over || expired(st, s)) return;
    if (st.turns <= 5) st.lands5 += lands;
    if (!st.firstCmd && P.cmdCount > 0) st.firstCmd = st.turns;
    try { simCombat(P, D); } catch (e) { CTX.errors++; }
    mark('combat');
    if (s.over) return;
    try { checkDeaths(); } catch (e) {}
    mark('deaths');
    try { endStepTriggers(P); clearTemp(P); } catch (e) {}
    try { checkLife(); } catch (e) {}
    mark('end');
    /* Se cede el hilo entre partidas (en `runAll`), no entre turnos: cada turno
       es trabajo corto y una espera por turno hacía que el navegador frenase
       la tanda a 1 s por espera. */
  }

  const countLands = hand => (hand || []).filter(isLandCard).length;

  async function playGame(deckA, deckB, seatCheck) {
    const s = g();
    const A = mkPlayer('Sim A', deckA, 0);
    const B = mkPlayer('Sim B', deckB, 1);
    resetGame(A, B);
    CTX = { errors: 0 };
    try { dealCommandLands(A); dealCommandLands(B); } catch (e) {}
    try { draw(A, 5); } catch (e) {}
    try { draw(B, 5); } catch (e) {}
    mulliganFor(A); mulliganFor(B);
    const mine = seatCheck ? A : B;
    const st = { turns: 0, lands5: 0, firstCmd: 0, expired: false, deadline: 0 };
    const badStart = countLands(mine.hand) < 2 || countLands(mine.hand) > 5;
    const t0 = Date.now();
    st.deadline = t0 + (Number(window.__simGameMs) || GAME_MS);
    /* el motor mira este tope en `aiCast`: un turno no puede pasarse del
       presupuesto de la partida (antes podía encadenar cartas sin fin) */
    window.__simDeadline = st.deadline;
    let active = 0;
    while (!s.over && st.turns < TURN_LIMIT && Date.now() < st.deadline) {
      st.turns++;
      s.turn = active === 0 ? 'you' : 'ai';
      s.turnNo = st.turns;
      try { await simTurn(active === 0 ? A : B, active === 0 ? B : A, st); } catch (e) { CTX.errors++; }
      if (s.over) break;
      active = 1 - active;
    }
    if (!s.over && Date.now() >= st.deadline) st.expired = true;   /* se acabó el tiempo */
    /* `winner` es el asiento que gana: 1 = A, 2 = B, 0 = empate. Los dos
       primeros casos daban el punto a quien se quedaba a cero: como casi todas
       las partidas acaban por daño, la tabla del banco salía al revés (WU
       "dominaba" con 68 % cuando en realidad perdía más de lo que ganaba). */
    let winner = 0;
    if (s.over) {
      /* el motor ya sabe quién gana (endGame o endDraw): se usa ese dato antes de
         mirar la vida, porque perder por biblioteca vacía deja vida positiva */
      const ew = s._simWinner;
      if (ew === 'draw') winner = 0;
      else if (ew === 'you') winner = 1;
      else if (ew === 'ai') winner = 2;
      else if (A.life <= 0 && B.life > 0) winner = 2;
      else if (B.life <= 0 && A.life > 0) winner = 1;
      else if (A.life <= 0 && B.life <= 0) winner = 0;
      else winner = A.life > B.life ? 1 : (B.life > A.life ? 2 : 0);
    }
    window.__simDeadline = 0;
    if (st.expired) return null;   /* sin acabar: no vale como partida */
    const myWon = seatCheck ? winner === 1 : winner === 2;
    const myLost = seatCheck ? winner === 2 : winner === 1;
    return {
      win: myWon ? 1 : (myLost ? -1 : 0), turns: st.turns,
      life: Math.max(0, mine.life), cmd: mine.cmdCount || 0,
      bad: badStart ? 1 : 0, lands5: st.lands5, firstCmd: st.firstCmd,
      errors: CTX.errors, ms: Date.now() - t0,
    };
  }

  /* ---------- banco ---------- */

  let CANCEL = false;

  function collectionsWithCards() {
    const list = (window.__capColl && window.__capColl.list) ? window.__capColl.list() : [];
    return (list || []).filter(c => COLORS.filter(k => (c.packs[k] || []).length).length >= 2);
  }

  function okPairs(packs) {
    return PAIRS.filter(p => (packs[p[0]] || []).length && (packs[p[1]] || []).length);
  }

  async function runAll(opts) {
    opts = opts || {};
    const per = Math.max(1, Math.min(50, opts.per || 10));
    const cur = (window.__capColl && window.__capColl.current) ? window.__capColl.current() : null;
    if (!cur) throw new Error('Abre una colección en Mazos para poder probar.');
    const pairs = okPairs(cur.packs);
    if (!pairs.length) throw new Error('La colección no tiene dos colores con cartas.');

    const s = g();
    if (!s) throw new Error('El motor de juego no está cargado.');

    const saved = {};
    ['you', 'ai', 'seats', 'alive', 'mode', 'active', 'turn', 'turnNo', 'phase', 'log', 'over', 'busy', 'auto', 'selected', 'diff',
      '_heraldHidden', '_skipFirstDraw', '_diedTurn', '_attacked', '_leftBattlefieldThisTurn', '_simWinner'].forEach(k => { saved[k] = s[k]; });
    const mute = ['renderBoard', 'renderPhase', 'renderCommand', 'renderLog', 'jBanner', 'toast', 'burstAt', 'jimpact', 'floatAt', 'paint'];
    const muted = {};
    mute.forEach(fn => { try { if (typeof window[fn] === 'function') { muted[fn] = window[fn]; window[fn] = function () {}; } } catch (e) {} });
    const realEnd = typeof endGame === 'function' ? endGame : null;
    try { endGame = function (w) { const st = g(); if (st && !st.over) { st.over = true; st._simWinner = (w === 'you' || w === 'ai') ? w : null; } }; } catch (e) {}
    const realLog = typeof logLine === 'function' ? logLine : null;
    if (realLog) logLine = function (txt, cls) { const st = g(); if (st && Array.isArray(st.log)) { st.log.push({ t: txt, c: cls || '' }); if (st.log.length > 60) st.log.shift(); } };
    window.__simFast = true;
    CANCEL = false;

    const store = loadStore();
    const heralds = {};
    const testPairs = [];
    pairs.forEach(p => {
      const h = resolveHerald(p, cur.packs);
      heralds[p.join('')] = h;
      if (h) testPairs.push(p);
    });
    const sig = collectionSig(cur, heralds);
    const run = { rows: {}, timeouts: 0, added: 0, errors: 0, skipped: [] };
    pairs.forEach(p => { if (!heralds[p.join('')]) run.skipped.push(p.join('')); });
    const otherPool = collectionsWithCards().filter(c => c.idx !== cur.idx);
    const total = testPairs.length * per;
    let done = 0;

    try {
      for (const pair of testPairs) {
        if (CANCEL) break;
        const key = pair.join('');
        const cards = (cur.packs[pair[0]] || []).concat(cur.packs[pair[1]] || []);
        const herald = heralds[key];
        const deck = deckOf(cards, herald, pair, cur.set);
        const row = run.rows[key] = blankRow();

        for (let i = 0; i < per; i++) {
          if (CANCEL) break;
          /* rival: pareja al azar con criaturas, de otra colección; si no hay, de esta misma */
          let rival = null;
          const src = otherPool.length ? otherPool[Math.floor(Math.random() * otherPool.length)] : null;
          const pool = [];
          if (src) okPairs(src.packs).forEach(p => { const h = pickHerald(cardsOf(src.packs, p)); if (h) pool.push({ packs: src.packs, pair: p, herald: h, set: src.set }); });
          okPairs(cur.packs).forEach(p => { const h = pickHerald(cardsOf(cur.packs, p)); if (h) pool.push({ packs: cur.packs, pair: p, herald: h, set: cur.set }); });
          if (pool.length) {
            const q = pool[Math.floor(Math.random() * pool.length)];
            rival = deckOf(cardsOf(q.packs, q.pair), q.herald, q.pair, q.set);
          }
          if (!rival) { run.skipped.push(key); continue; }

          const seat = i % 2 === 0;
          let r = null;
          try {
            r = await playGame(seat ? deck : rival, seat ? rival : deck, seat);
          } catch (e) {
            r = null;
          }
          if (!r) {   /* partida cortada por el tope de tiempo: no se guarda */
            run.timeouts++;
            done++;
            if (opts.onProgress) { try { opts.onProgress({ pair: key, done: done, total: total }); } catch (e) {} }
            await breathe();
            continue;
          }
          if (opts.onGame) { try { opts.onGame({ pair: key, ms: r.ms, turns: r.turns, win: r.win }); } catch (e) {} }
          if (r.ms > (run.maxMs || 0)) run.maxMs = r.ms;
          if (r.ms > 500) run.slow = (run.slow || 0) + 1;
          row.games++;
          if (r.win > 0) row.wins++; else if (r.win < 0) row.losses++; else row.draws++;
          row.turns += r.turns;
          row.life += r.life;
          row.cmd += r.cmd;
          row.errors += r.errors;
          row.bad += r.bad;
          row.lands5 += r.lands5;
          row.firstCmd += r.firstCmd;
          if (!r.firstCmd) row.cmdNever++;
          run.errors += r.errors;
          run.added++;
          done++;
          if (opts.onProgress) { try { opts.onProgress({ pair: key, done: done, total: total }); } catch (e) {} }
          await breathe();
        }
        /* se guarda por pareja: si se cierra el navegador, lo jugado queda */
        mergeIntoStore(store, sig, key, run.rows[key], cur);
        saveStore(store);
      }
    } finally {
      window.__simFast = false;
      if (realEnd) { try { endGame = realEnd; } catch (e) {} }
      if (realLog) { try { logLine = realLog; } catch (e) {} }
      Object.keys(muted).forEach(fn => { try { window[fn] = muted[fn]; } catch (e) {} });
      Object.keys(saved).forEach(k => { s[k] = saved[k]; });
      ['rulesPick', 'stackAsk', 'stackPay', 'flashAsk'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); });
      try { if (s.you && typeof renderBoard === 'function') renderBoard(); } catch (e) {}
    }

    if (run.added) {
      const e = store.decks[sig];
      if (e) { e.sessions = (e.sessions || 0) + 1; saveStore(store); }
    }
    return { sig, added: run.added, timeouts: run.timeouts, canceled: CANCEL, entry: store.decks[sig], skipped: run.skipped, maxMs: run.maxMs || 0, slow: run.slow || 0 };
  }

  function mergeIntoStore(store, sig, key, row, cur) {
    let entry = store.decks[sig];
    if (!entry) {
      let prev = null;
      Object.keys(store.decks).forEach(k => {
        const e = store.decks[k];
        if ((e.meta && e.meta.name === cur.name) && (!prev || (e.updated || 0) > (prev.updated || 0))) prev = e;
      });
      entry = store.decks[sig] = {
        sig: sig, meta: { name: cur.name, set: cur.set, dirty: !!cur.dirty },
        rows: {}, runs: 0, updated: 0,
        sessions: 0,
        prev: prev ? { rows: prev.rows, sessions: prev.sessions, updated: prev.updated } : null,
      };
    }
    const dst = entry.rows[key] || (entry.rows[key] = blankRow());
    if (row.games) Object.keys(dst).forEach(k => { dst[k] = (dst[k] || 0) + (row[k] || 0); });
    entry.updated = Date.now();
    entry.meta = { name: cur.name, set: cur.set, dirty: !!cur.dirty };
  }

  /* ---------- resumen ---------- */

  function rowSummary(row) {
    const n = Math.max(1, row.games);
    return {
      games: row.games, wins: row.wins, losses: row.losses, draws: row.draws,
      winrate: row.games ? +(100 * row.wins / row.games).toFixed(1) : 0,
      avgTurns: +(row.turns / n).toFixed(1),
      avgLife: +(row.life / n).toFixed(1),
      avgHeraldCasts: +(row.cmd / n).toFixed(2),
      badHand: +(100 * (row.bad || 0) / n).toFixed(0),
      avgLands5: +((row.lands5 || 0) / n).toFixed(2),
      firstHerald: +((row.firstCmd || 0) / Math.max(1, row.games - (row.cmdNever || 0))).toFixed(1),
      neverHerald: row.cmdNever || 0,
      errors: row.errors,
    };
  }

  function totalSummary(entry) {
    const out = { games: 0, wins: 0, losses: 0, draws: 0, turns: 0, life: 0, cmd: 0, errors: 0, bad: 0, lands5: 0, firstCmd: 0, cmdNever: 0, runs: entry ? (entry.sessions || 0) : 0, byPair: {} };
    if (!entry) return out;
    Object.keys(entry.rows).forEach(k => {
      const r = entry.rows[k];
      out.byPair[k] = rowSummary(r);
      ['games', 'wins', 'losses', 'draws', 'turns', 'life', 'cmd', 'errors', 'bad', 'lands5', 'firstCmd', 'cmdNever'].forEach(f => { out[f] += (r[f] || 0); });
    });
    const n = Math.max(1, out.games);
    out.winrate = out.games ? +(100 * out.wins / out.games).toFixed(1) : 0;
    out.avgTurns = +(out.turns / n).toFixed(1);
    out.avgLife = +(out.life / n).toFixed(1);
    out.badHand = +(100 * out.bad / n).toFixed(0);
    out.avgLands5 = +(out.lands5 / n).toFixed(2);
    out.firstHerald = +(out.firstCmd / Math.max(1, out.games - out.cmdNever)).toFixed(1);
    return out;
  }

  /* ---------- panel ---------- */

  const UI = { per: 10, busy: false, showPrev: false, heralds: loadHeralds() };   /* heralds: {WU:{mode:'auto'|'random'|'manual', name}} */

  function col() { try { return (window.__capColl && window.__capColl.current) ? window.__capColl.current() : null; } catch (e) { return null; } }

  const cardsOf = (packs, pair) => (packs[pair[0]] || []).concat(packs[pair[1]] || []);

  /* heraldo de una pareja según lo elegido en el panel. Devuelve null si la pareja no tiene criaturas. */
  function resolveHerald(pair, packs) {
    const key = pair.join('');
    const cards = cardsOf(packs, pair);
    const list = beastsOf(cards);
    const cfg = UI.heralds[key];
    if (cfg && cfg.mode === 'manual' && cfg.name && list.indexOf(cfg.name) < 0) {
      /* el heraldo guardado no está en esta colección: vuelve a automático */
      UI.heralds[key] = { mode: 'auto', name: '' };
      saveHeralds();
      return pickHerald(cards);
    }
    if (cfg && cfg.name && list.indexOf(cfg.name) >= 0) return cfg.name;
    if (cfg && cfg.mode === 'random') {
      const pick = list.length ? list[Math.floor(Math.random() * list.length)] : null;
      cfg.name = pick || '';
      if (pick) saveHeralds();
      return pick;
    }
    return pickHerald(cards);
  }

  function fillHeraldRows() {
    const box = document.getElementById('btHeralds');
    if (!box) return;
    const c = col();
    if (!c) { box.innerHTML = ''; return; }
    const pairs = okPairs(c.packs);
    box.innerHTML = pairs.map(p => {
      const key = p.join('');
      const cards = cardsOf(c.packs, p);
      const cfg = UI.heralds[key] || { mode: 'auto', name: '' };
      const auto = pickHerald(cards);
      const rnd = cfg.mode === 'random' ? (cfg.name || '') : '';
      const val = cfg.mode === 'manual' ? 'm:' + cfg.name : (cfg.mode === 'random' ? 'random' : 'auto');
      const opts =
        '<option value="auto">Automático · ' + esc(auto || '—') + '</option>' +
        '<option value="random">Al azar' + (rnd ? ' · ' + esc(rnd) : '') + '</option>' +
        beastsOf(cards).map(n => '<option value="m:' + esc(n) + '">' + esc(n) + '</option>').join('');
      return '<label class="bt-hrow"><span>' + key + '</span><select data-pair="' + key + '">' + opts + '</select></label>';
    }).join('');
    const missing = pairs.filter(p => !pickHerald(cardsOf(c.packs, p))).map(p => p.join(''));
    const note = document.getElementById('btHN');
    if (note) note.textContent = missing.length ? ('Sin criaturas, no se prueban: ' + missing.join(', ') + '. Añade una criatura a cada color.') : '';
    Array.prototype.forEach.call(box.querySelectorAll('select[data-pair]'), sel => {
      const key = sel.getAttribute('data-pair');
      const cfg = UI.heralds[key] || { mode: 'auto', name: '' };
      sel.value = cfg.mode === 'manual' ? 'm:' + cfg.name : (cfg.mode === 'random' ? 'random' : 'auto');
    });
    box.onchange = function (ev) {
      const sel = ev.target;
      if (!sel || !sel.getAttribute || !sel.getAttribute('data-pair')) return;
      const key = sel.getAttribute('data-pair');
      const pair = key.split('');
      const cc = col();
      if (!cc) return;
      const cards = cardsOf(cc.packs, pair);
      const v = sel.value;
      if (v.slice(2) && beastsOf(cards).indexOf(v.slice(2)) < 0) return;   /* solo criaturas */
      if (v === 'auto') UI.heralds[key] = { mode: 'auto', name: '' };
      else if (v === 'random') UI.heralds[key] = { mode: 'random', name: '' };
      else UI.heralds[key] = { mode: 'manual', name: v.slice(2) };
      resolveHerald(pair, cc.packs);   /* fija el al azar una vez */
      saveHeralds();
      fillHeraldRows();
      paint();
    };
  }

  function block(html) { const p = document.getElementById('btOut'); if (p) p.innerHTML = html; }

  function warnStrip(older) {
    return '<p class="bt-warn">La colección cambió desde la última prueba: el registro anterior ya no vale. <button type="button" class="bt-mini" id="btPrev">' +
      (UI.showPrev ? 'Ocultar el anterior' : 'Ver el anterior') + '</button></p>';
  }

  function tableHtml(byPair) {
    const keys = Object.keys(byPair).sort();
    if (!keys.length) return '';
    const td = (v) => '<td>' + v + '</td>';
    return '<table class="bt-tbl"><thead><tr><th>Mazo</th><th>Partidas</th><th>Gana</th><th>Winrate</th><th>Turnos</th><th>Heraldo</th><th>Tierras 1-5</th><th>Err.</th></tr></thead><tbody>' +
      keys.map(k => {
        const r = byPair[k];
        return '<tr><td><b>' + k + '</b></td>' + td(r.games) + td(r.wins) + td(r.games ? '<b>' + r.winrate + '%</b>' : '—') + td(r.avgTurns) + td(r.neverHerald === r.games ? 'nunca' : r.firstHerald) + td(r.avgLands5) + td(r.errors) + '</tr>';
      }).join('') + '</tbody></table>';
  }

  function abHtml(cur, prev) {
    if (!prev || !prev.games || !cur.games) return '';
    const d = (x, y, dec) => { const v = y - x; return '<b class="' + (v > 0 ? 'bt-up' : v < 0 ? 'bt-dn' : '') + '">' + (v > 0 ? '+' : '') + v.toFixed(dec == null ? 1 : dec) + '</b>'; };
    return '<div class="bt-ab"><div class="bt-abt">Antes / ahora (mismo mazo, colección distinta)</div>' +
      '<table class="bt-tbl"><thead><tr><th>Dato</th><th>Antes</th><th>Ahora</th><th>Cambio</th></tr></thead><tbody>' +
      '<tr><td>Victorias</td><td>' + prev.winrate + '%</td><td>' + cur.winrate + '%</td><td>' + d(prev.winrate, cur.winrate) + '</td></tr>' +
      '<tr><td>Turnos</td><td>' + prev.avgTurns + '</td><td>' + cur.avgTurns + '</td><td>' + d(prev.avgTurns, cur.avgTurns) + '</td></tr>' +
      '<tr><td>Mano mala</td><td>' + prev.badHand + '%</td><td>' + cur.badHand + '%</td><td>' + d(prev.badHand, cur.badHand, 0) + '</td></tr>' +
      '</tbody></table></div>';
  }

  function paint() {
    const host = document.getElementById('btOut');
    const st = document.getElementById('btStatus');
    if (!host) return;
    fillHeraldRows();
    const c = col();
    if (!c) { block('<p class="bt-note">' + _bt('No hay ninguna colección abierta en Mazos.', 'No collection is open in Decks.', 'Aucune collection ouverte dans Decks.') + '</p>'); return; }
    const pairs = okPairs(c.packs);
    if (!pairs.length) {
      block('<p class="bt-note">' + _bt('Esta colección está vacía: añade cartas a dos colores para poder probar.', 'This collection is empty: add cards to two colours to test.', 'Cette collection est vide : ajoutez des cartes à deux couleurs pour tester.') + '</p>');
      return;
    }
    const store = loadStore();
    const heralds = {};
    const testPairs = [];
    pairs.forEach(p => { const h = resolveHerald(p, c.packs); heralds[p.join('')] = h; if (h) testPairs.push(p); });
    const sig = collectionSig(c, heralds);
    const entry = store.decks[sig];
    const total = totalSummary(entry);
    const others = collectionsWithCards().filter(x => x.idx !== c.idx).length;

    if (!entry) {
      let older = null;
      Object.keys(store.decks).forEach(k => {
        const e = store.decks[k];
        if (e.meta && e.meta.name === c.name && (!older || (e.updated || 0) > (older.updated || 0))) older = e;
      });
      block((older ? warnStrip(older) : '') +
        (older && UI.showPrev ? '<p class="bt-warn">Resultado anterior (colección con otras cartas).</p>' + tableHtml(totalSummary(older).byPair) + '<p class="bt-pv">' + new Date(older.updated).toLocaleString() + '</p>' : '') +
        (testPairs.length
          ? '<p class="bt-note">' + _bt('Aún no hay pruebas de esta colección. Pulsa «Calcular»: ', 'No tests yet for this collection. Press “Calculate”: ', 'Aucun test pour cette collection. Appuyez sur « Calculer » : ') + testPairs.length + _bt(' mazos × ', ' decks × ', ' decks × ') + UI.per + _bt(' partidas = ', ' games = ', ' parties = ') + (testPairs.length * UI.per) + '.' + (testPairs.length < pairs.length ? _bt(' Las parejas sin criaturas no se prueban.', ' Pairs without creatures are not tested.', ' Les paires sans créatures ne sont pas testées.') : '') + '</p>'
          : '<p class="bt-note">' + _bt('Ninguna pareja tiene criaturas. El heraldo debe ser una criatura: añade al menos una criatura a cada color.', 'No pair has creatures. The herald must be a creature: add at least one creature to each colour.', 'Aucune paire n’a de créatures. Le héraut doit être une créature : ajoutez au moins une créature par couleur.') + '</p>'));
      const b = document.getElementById('btPrev');
      if (b) b.onclick = () => { UI.showPrev = !UI.showPrev; paint(); };
      if (st && !UI.busy) st.textContent = '';
      return;
    }

    if (st && !UI.busy) {
      st.textContent = testPairs.length + _bt(' mazos · contra ', ' decks · against ', ' decks · contre ') + (others ? others + _bt(' colección', ' collection', ' collection') + (others > 1 ? _bt('es', 's', 's') : '') + _bt(' guardada', ' saved', ' enregistrée') + (others > 1 ? _bt('s', 's', 's') : '') : _bt('esta misma colección', 'this same collection', 'cette même collection')) +
        _bt(' (sin guardar: ', ' (unsaved: ', ' (non enregistré : ') + (c.dirty ? _bt('sí', 'yes', 'oui') : _bt('no', 'no', 'non')) + ')';
    }
    block(
      '<div class="bt-kpi"><span><b>' + total.games + '</b> partidas</span><span><b>' + total.winrate + '%</b> victorias</span>' +
      '<span><b>' + total.avgTurns + '</b> turnos</span><span><b>' + total.badHand + '%</b> mano mala</span>' +
      '<span><b>' + total.errors + '</b> errores</span><span><b>' + total.runs + '</b> tandas</span></div>' +
      tableHtml(total.byPair) +
      abHtml(total, totalSummary(entry.prev)) +
      '<p class="bt-pv">Firma ' + esc(sig) + ' · última tanda ' + new Date(entry.updated).toLocaleString() + '</p>');
  }

  function build() {
    const host = document.getElementById('ccTestHost');
    if (!host || document.getElementById('btPanel')) return !!document.getElementById('btPanel');
    const st = document.createElement('style');
    st.id = 'btCss';
    st.textContent =
      '#btPanel{display:block!important;margin:12px 0 4px;padding:14px 15px;border:1px solid #ffffff1a;border-radius:12px;background:#0d151cd9;color:#e9e0c9;font:600 12.5px/1.4 "Hanken Grotesk",system-ui,sans-serif}' +
      '#btPanel .bt-hd{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;margin-bottom:10px}' +
      '#btPanel .bt-hd b{font-family:Fraunces,serif;font-size:15.5px;color:#f6ecd4}' +
      '#btPanel .bt-hd span{font-size:11px;color:#93a5b8;font-weight:500}' +
      '#btPanel .bt-row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}' +
      '#btPanel label{display:flex;flex-direction:column;gap:3px;font-size:10.5px;letter-spacing:.04em;text-transform:uppercase;color:#93a5b8}' +
      '#btPanel input{background:#101a24;color:#e9e0c9;border:1px solid #ffffff22;border-radius:7px;padding:6px 8px;font:600 12px "Hanken Grotesk",system-ui,sans-serif;width:80px}' +
      '#btPanel button{background:#22303d;color:#f4d98a;border:1px solid #e8cf9166;border-radius:8px;padding:7px 14px;font:700 11.5px "Hanken Grotesk",system-ui,sans-serif;cursor:pointer}' +
      '#btPanel button:hover:not(:disabled){background:#2c3c4b;border-color:#e8cf91}' +
      '#btPanel button:disabled{opacity:.45;cursor:default}' +
      '#btPanel button.bt-del{background:transparent;color:#d9a08f;border-color:#ffffff1f}' +
      '#btPanel button.bt-del:hover{color:#ffb39b;border-color:#d98f7f}' +
      '#btPanel button.bt-mini{padding:3px 8px;font-size:10.5px;margin-left:6px}' +
      '#btPanel .bt-st{margin:9px 0;font-size:11.5px;color:#a8bccd;min-height:15px}' +
      '#btPanel .bt-warn{margin:0 0 8px;padding:7px 10px;border:1px solid #d9a08f4d;border-radius:7px;background:#2a1a16;color:#f2cbbd;font-size:11.5px}' +
      '#btPanel .bt-kpi{display:flex;flex-wrap:wrap;gap:14px;margin:4px 0 10px;font-size:11.5px;color:#b9c9d8}' +
      '#btPanel .bt-kpi b{color:#f4d98a;font-size:14px;margin-right:4px}' +
      '#btPanel .bt-tbl{width:100%;border-collapse:collapse;font-size:11.5px;margin:2px 0 8px}' +
      '#btPanel .bt-tbl th,#btPanel .bt-tbl td{padding:4px 6px;border-bottom:1px solid #ffffff12;text-align:right}' +
      '#btPanel .bt-tbl th:first-child,#btPanel .bt-tbl td:first-child{text-align:left}' +
      '#btPanel .bt-tbl th{font-size:10px;letter-spacing:.04em;text-transform:uppercase;color:#93a5b8}' +
      '#btPanel .bt-up{color:#8fd9a0;font-weight:700}#btPanel .bt-dn{color:#e08f7f;font-weight:700}' +
      '#btPanel .bt-ab{margin:6px 0 4px;padding-top:6px;border-top:1px solid #ffffff12}' +
      '#btPanel .bt-abt{font-size:10.5px;letter-spacing:.04em;text-transform:uppercase;color:#93a5b8;margin-bottom:4px}' +
      '#btPanel .bt-hdet{margin:2px 0 8px;font-size:11px;color:#93a5b8}' +
      '#btPanel .bt-hdet summary{cursor:pointer;font-weight:700;letter-spacing:.04em;text-transform:uppercase;font-size:10.5px}' +
      '#btPanel .bt-hlist{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:6px 12px;margin-top:8px}' +
      '#btPanel .bt-hrow{display:flex;align-items:center;gap:8px}' +
      '#btPanel .bt-hrow span{width:26px;color:#f4d98a;font-weight:700}' +
      '#btPanel .bt-hrow select{flex:1;min-width:0;background:#101a24;color:#e9e0c9;border:1px solid #ffffff22;border-radius:7px;padding:5px 7px;font:600 11.5px "Hanken Grotesk",system-ui,sans-serif}' +
      '#btPanel .bt-note{margin:4px 0;font-size:11px;line-height:1.45;color:#8fa2b3;font-weight:500}' +
      '#btPanel .bt-pv{margin:2px 0 0;font-size:10.5px;color:#7d8fa0;font-weight:500}';
    document.head.appendChild(st);

    const sec = document.createElement('section');
    sec.id = 'btPanel';
    sec.innerHTML =
      '<div class="bt-hd"><b>' + _bt('Probar mazo', 'Test deck', 'Tester le deck') + '</b><span>' + _bt('Las 10 parejas de la colección, contra parejas al azar de otras colecciones', 'The 10 pairs of the collection, against random pairs from other collections', 'Les 10 paires de la collection, contre des paires aléatoires d’autres collections') + '</span></div>' +
      '<div class="bt-row">' +
      '<label>' + _bt('Partidas por pareja', 'Games per pair', 'Parties par paire') + ' <input id="btN" type="number" min="1" max="50" value="' + UI.per + '"></label>' +
      '<button id="btGo" type="button">' + _bt('Calcular', 'Calculate', 'Calculer') + '</button>' +
      '<button id="btCancel" type="button" disabled>' + _bt('Cancelar', 'Cancel', 'Annuler') + '</button>' +
      '<button id="btDel" type="button" class="bt-del" title="' + _bt('Borra los resultados guardados de esta colección', 'Deletes the saved results of this collection', 'Efface les résultats enregistrés de cette collection') + '">' + _bt('Borrar', 'Delete', 'Effacer') + '</button>' +
      '</div>' +
      '<details class="bt-hdet"><summary>' + _bt('Heraldo por pareja', 'Herald per pair', 'Héraut par paire') + '</summary><div id="btHeralds" class="bt-hlist"></div><div id="btHN" class="bt-note"></div></details>' +
      '<div id="btStatus" class="bt-st"></div><div id="btOut"></div>';
    host.appendChild(sec);

    const go = sec.querySelector('#btGo'), canc = sec.querySelector('#btCancel'), del = sec.querySelector('#btDel'), stt = sec.querySelector('#btStatus');
    sec.querySelector('#btN').onchange = function () { UI.per = Math.max(1, Math.min(50, +this.value || 10)); paint(); };

    go.onclick = async () => {
      UI.busy = true; UI.showPrev = false;
      go.disabled = true; del.disabled = true; canc.disabled = false;
      stt.textContent = 'Preparando…';
      let msg = '';
      try {
        const r = await runAll({
          per: UI.per,
          onProgress: p => { stt.textContent = 'Jugando ' + p.pair + ' · ' + p.done + '/' + p.total; },
        });
        const sk = (r.skipped && r.skipped.length) ? (' Sin criaturas, sin prueba: ' + r.skipped.join(', ') + '.') : '';
        const best = r.maxMs ? (' La más lenta: ' + (r.maxMs < 1000 ? r.maxMs + ' ms' : (r.maxMs / 1000).toFixed(1) + ' s') + '.') : '';
        msg = r.canceled ? ('Cancelado: ' + r.added + ' partidas guardadas.' + sk) : ('Listo: ' + r.added + ' partidas' + (r.timeouts ? ', ' + r.timeouts + ' descartadas por lentas' : '') + '.' + best + sk);
      } catch (e) {
        msg = 'Error: ' + ((e && e.message) || e);
      } finally {
        UI.busy = false; go.disabled = false; del.disabled = false; canc.disabled = true;
        paint();
        if (msg) stt.textContent = msg;   /* el resumen va después de repintar, si no se pierde */
      }
    };
    canc.onclick = () => { CANCEL = true; stt.textContent = 'Cancelando…'; };
    del.onclick = () => {
      const c = col();
      const store = loadStore();
      if (c) {
        const hs = {};
        okPairs(c.packs).forEach(p => { hs[p.join('')] = resolveHerald(p, c.packs); });
        const sig = collectionSig(c, hs);
        if (store.decks[sig]) { delete store.decks[sig]; saveStore(store); }
      }
      paint();
      stt.textContent = 'Resultados borrados.';
    };

    paint();
    return true;
  }

  let pending = 0;
  function scheduleRefresh() {
    clearTimeout(pending);
    pending = setTimeout(() => { if (!UI.busy && document.getElementById('btPanel')) paint(); }, 250);
  }

  function observe() {
    const an = document.getElementById('ccAnalysis');
    if (!an || an.__btObs) return;
    an.__btObs = true;
    try { new MutationObserver(scheduleRefresh).observe(an, { childList: true, subtree: true }); } catch (e) {}
  }

  function install() {
    if (typeof document === 'undefined') return;
    if (build()) { observe(); return; }
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      if (build()) { observe(); clearInterval(iv); }
      else if (tries > 40) clearInterval(iv);
    }, 500);
  }

  window.openDeckTest = function () {
    install();
    const host = document.getElementById('ccTestHost');
    if (host) { try { host.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
    paint();
    return true;
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(install, 600); });
  else setTimeout(install, 600);

  window.__battleTest = {
    run: runAll, clear: clearStore, store: loadStore, ui: build, paint: paint,
    cancel: function () { CANCEL = true; }, summary: rowSummary, total: totalSummary,
    game: playGame, deadline: () => window.__simDeadline,
    state: function () { return { busy: UI.busy, per: UI.per, cancel: CANCEL }; },
  };
})();
