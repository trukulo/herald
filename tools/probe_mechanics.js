/* Herald · banco de pruebas en partida real
   Load in index.html from the browser console:
     const s = document.createElement('script'); s.src = 'tools/probe_mechanics.js'; document.body.appendChild(s);
   Then: await __mechProbe()   (it also leaves the result in window.__mechResult)

   It plays a real game (mkPlayer + the engine's own cast/ability code) and
   checks Channel, Unearth, Prototype, Reconfigure, Ninjutsu, Blight,
   Dropkick Bomber, Haphazard Bombardment, Blast Zone, dungeons and the AI
   instants. Card data comes from effectcraft/cache, so the sets load first. */
(() => {
  const BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  const nm = x => (x && (x.name || (x.card && x.card.name))) || '';
  const g = () => (typeof G !== 'undefined' ? G : null);

  function deckFor() {
    return {
      name: 'Prueba · mecánicas', cards: ['Forest', 'Mountain', 'Island', 'Swamp', 'Plains'],
      captain: 'Shivan Dragon', commander: 'Shivan Dragon',
      identity: ['R'], sets: 'FDN', source: 'fdn', basicArt: {}, basicArtLang: ''
    };
  }

  function clearP(p) {
    p.bf = []; p.hand = []; p.gy = []; p.exile = []; p.lib = [];
    p.life = 20; p.landPlayed = false; p.cmdCount = 0;
    p._dungeon = null; p._initiative = false;
  }

  function landsFor(p, n, kind) {
    for (let i = 0; i < n; i++) {
      const x = instantiate(kind, false, p.deck);
      if (!x) return;
      x.tapped = false; x.summoning = false;
      p.bf.push(x);
    }
  }
  const lands = (n, kind) => landsFor(g().you, n, kind);

  function perm(name, p) {
    const x = instantiate(name, false, (p || g().you).deck);
    if (!x) return null;
    x.summoning = false; x.tapped = false;
    (p || g().you).bf.push(x);
    return x;
  }

  function fresh() {
    const s = g();
    s.over = false; s.turn = 'you'; s.turnNo = 9; s.phase = 'main1';
    s.stack.length = 0; s._stackPaused = false;
    if (s.selected && s.selected.clear) s.selected.clear();
    clearP(s.you); clearP(s.ai);
    s.you.lib = Array(20).fill('Forest');
    s.ai.lib = Array(20).fill('Forest');
    ['W', 'U', 'B', 'R', 'G'].forEach(k => lands(3, BASIC[k]));
    ['R', 'U', 'B'].forEach(k => landsFor(s.ai, 4, BASIC[k]));
    renderBoard();
  }

  /* el panel de habilidades sale al marcar el permanente, como con un clic */
  function abilityButtons(p) {
    try { g().permSel = p.id; renderBoard(); } catch (e) { }
    return Array.prototype.slice.call(document.querySelectorAll('#jCmd [data-ab]'));
  }

  const tou = x => ((x && x.card && x.card.tou) || 0) + (x && x.ctr || 0) - (x && x.mctr || 0) + (x && x.b || 0);
  const pow = x => ((x && x.card && x.card.pow) || 0) + (x && x.ctr || 0) - (x && x.mctr || 0) + (x && x.a || 0);

  window.__mechProbe = async function () {
    const out = [];
    window.__mechStep = 'empieza';
    window.__mechResult = null;
    const T = (name, pass, detail) => { out.push({ name, pass: !!pass, detail: detail || '' }); window.__mechStep = name; };
    const notes = [];
    const diag = {};

    try {
      for (const code of ['neo', 'bro', 'ecl', 'dom', 'war']) {
        try { await window.HeraldCache.cachedPool(code); }
        catch (e) { notes.push('no carga ' + code + ': ' + (e && e.message || e)); }
      }
      diag.cards = ['Careful Cultivation', 'Combat Courier', 'Combat Thresher', 'Lion Sash',
        'Moon-Circuit Hacker', 'Gristle Glutton', 'Dropkick Bomber', 'Blast Zone', 'Haphazard Bombardment', 'Cast Down']
        .reduce((o, n) => (o[n] = !!cardOf(n), o), {});
      window.__mechStep = 'mesa';
      const s = g();
      s.mode = 'duel';
      s.seats = [mkPlayer('Tú', deckFor(), 0), mkPlayer('IA', deckFor(), 1)];
      s.you = s.seats[0]; s.ai = s.seats[1]; s.alive = [true, true]; s.active = 0;
      s.turn = 'you'; s.turnNo = 1; s.phase = 'main1'; s.log = []; s.over = false;
      s.busy = false; s.auto = false; s.diff = 'normal';
      s.stack = []; s._stackAiPassed = false; s._stackYouPassed = false; s._flashDone = false;
      s._seenBf = new Set(); s._handCount = 0;
      document.body.classList.add('playing');
      renderBoard();
      diag.started = !!s.you;
    } catch (e) {
      T('Empezar la partida', false, String(e && e.message || e));
      window.__mechResult = { out, notes, diag };
      return window.__mechResult;
    }

    /* 1 · CHANNEL — Careful Cultivation «{1}{G}: 1/1 Monk» */
    try {
      fresh();
      g().you.hand = ['Careful Cultivation'];
      renderBoard();
      const btn = document.querySelector('#jYouHand .hcard .rac-ch');
      const ok = window.ACTIVATE.doChannel(g().you, 0, false);
      const token = g().you.bf.find(x => /Human Monk/i.test(String(x.card.type || '')));
      const tapped = g().you.bf.filter(x => x.tapped).length;
      T('Channel', ok && !!btn && g().you.hand.length === 0 &&
        g().you.gy.indexOf('Careful Cultivation') >= 0 && !!token && tapped > 0,
        { boton: !!btn, mano: g().you.hand.length, gy: g().you.gy, fichas: g().you.bf.map(nm).filter(n => !n.match(/^Plains|Island|Swamp|Mountain|Forest$/)), tierrasGiradas: tapped });
    } catch (e) { T('Channel', false, String(e.message || e)); }

    /* 2 · UNEARTH — Combat Courier «{U}: vuelve con prisa y se exilia al final» */
    try {
      fresh();
      g().you.gy = ['Combat Courier'];
      const ok = window.ACTIVATE.doUnearth(g().you, 'Combat Courier', false);
      const p = g().you.bf.find(x => /Combat Courier/.test(nm(x)));
      const haste = !!(p && (p.tempKw || []).join(',').match(/haste/));
      (window.END_TURN_HOOKS || []).forEach(f => { try { f(g().you); } catch (e) { } });
      const exiled = (g().you.exile || []).indexOf('Combat Courier') >= 0;
      T('Unearth', ok && !!p && p.summoning === false && haste && exiled && g().you.bf.indexOf(p) < 0,
        { volvio: !!p, prisa: haste, exiliada: exiled, bf: g().you.bf.map(nm).filter(n => !/^Plains|Island|Swamp|Mountain|Forest$/.test(n)), exilio: g().you.exile });
    } catch (e) { T('Unearth', false, String(e.message || e)); }

    /* 3 · PROTOTYPE — Combat Thresher «{2}{W} — 1/1» */
    try {
      fresh();
      g().you.hand = ['Combat Thresher'];
      renderBoard();
      const btn = document.querySelector('#jYouHand .hcard .rpr-proto');
      const ok = window.PROTO.doProto(g().you, 0, false);
      const p = g().you.bf.find(x => /Combat Thresher/.test(nm(x)));
      T('Prototype', ok && !!btn && !!p && p.pow === 1 && p.tou === 1 && p.card.cmc === 3 &&
        (p.card.colors || []).join('') === 'W',
        { boton: !!btn, pow: p && p.pow, tou: p && p.tou, cmc: p && p.card.cmc, colores: p && p.card.colors, tipo: p && p.card.type });
    } catch (e) { T('Prototype', false, String(e.message || e)); }

    /* 4 · RECONFIGURE — Lion Sash «{2}: anexar o soltar» */
    try {
      fresh();
      g().you.hand = ['Lion Sash'];
      const castOk = playFromHand(g().you, 0);
      const sash = g().you.bf.find(x => /Lion Sash/.test(nm(x)));
      const buddy = perm('Combat Courier');
      renderBoard();
      const btn = document.querySelector('.rpr-reconf');
      const att = sash ? window.PROTO.doReconfig(g().you, sash, buddy, false) : false;
      const attached = !!sash && window.PROTO.isAttached(sash) && sash.equipTo === buddy.id && sash.card.creature === false;
      const det = sash ? window.PROTO.doReconfig(g().you, sash, null, false) : false;
      T('Reconfigure', castOk && !!btn && att && attached && det && sash.card.creature !== false,
        { lanzada: castOk, boton: !!btn, anexada: attached, suelta: det, criaturaOtraVez: sash && sash.card.creature });
    } catch (e) { T('Reconfigure', false, String(e.message || e)); }

    /* 5 · NINJUTSU — Moon-Circuit Hacker «{U}» */
    try {
      fresh();
      g().turn = 'you'; g().phase = 'combat';
      g().you.hand = ['Moon-Circuit Hacker'];
      const atk = perm('Combat Courier');
      atk.tapped = true; atk.attacking = true; atk.attacking = true;
      if (g().selected && g().selected.add) g().selected.add(atk.id);   /* el atacante elegido */
      renderBoard();
      const btn = document.querySelector('#jYouHand .hcard .rnj-nin');
      const ok = window.NINJUTSU.doNinjutsu(g().you, 0, atk, false);
      const ninja = g().you.bf.find(x => /Moon-Circuit/.test(nm(x)));
      T('Ninjutsu', ok && !!btn && !!ninja && ninja.tapped && ninja.attacking &&
        g().you.hand.indexOf('Combat Courier') >= 0 && g().you.bf.indexOf(atk) < 0,
        { boton: !!btn, ninja: !!ninja, girado: ninja && ninja.tapped, atacando: ninja && ninja.attacking, mano: g().you.hand });
    } catch (e) { T('Ninjutsu', false, String(e.message || e)); }

    /* 6 · BLIGHT — Gristle Glutton «{T}, Blight 1: descarta y roba» */
    try {
      fresh();
      g().you.hand = ['Island'];
      const gl = perm('Gristle Glutton');
      const big = perm('Shivan Dragon');
      renderBoard();
      const t0 = tou(big);
      const neg = () => (g().you.bf || []).reduce((s, x) => s + (x.mctr || 0), 0);
      const m0 = neg();
      const btns = abilityButtons(gl);
      const opt = btns.map(b => b.textContent.trim() + ' · ' + (b.title || ''));
      const pick = btns.find(b => /blight/i.test((b.textContent || '') + ' ' + (b.title || '')));
      const hand0 = g().you.hand.length;
      if (pick) pick.click();
      const m1 = neg();
      const t1 = tou(big);
      T('Blight', !!pick && m1 === m0 + 1,
        { botones: opt, contadores: m0 + '→' + m1, toughness: t0 + '→' + t1, girado: gl.tapped, mano: hand0 + '→' + g().you.hand.length, log: g().log.slice(-2).map(l => l.t) });
    } catch (e) { T('Blight', false, String(e.message || e)); }

    /* 7 · DROPKICK BOMBER — +1/+1 a otros Trasgos y «{R}: volar» */
    try {
      fresh();
      const dk = perm('Dropkick Bomber');
      const gob = perm('Gristle Glutton');
      renderBoard();
      const anthem = (typeof bonusOf === 'function' ? bonusOf(gob, 'p') : 0);
      const btns = abilityButtons(dk);
      const opt = btns.map(b => b.textContent.trim() + ' · ' + (b.title || ''));
      const pick = btns.find(b => /volar|flying/i.test((b.title || '') + (b.textContent || '')));
      if (pick) pick.click();
      /* el elegido se pide con el panel del motor: se toma la primera opción */
      const q = document.querySelector('#rulesPick .rpk-opts [data-i]');
      if (q) q.click();
      const flying = (gob.tempKw || []).indexOf('flying') >= 0;
      /* sin botón, se prueba la capa por su gancho (applySpell) */
      let viaHook = false;
      if (!pick) {
        try {
          applySpell(g().you, { name: 'Dropkick Bomber', oracle: '{R}: Until end of turn, another target Goblin you control gains flying and "When this creature deals combat damage, sacrifice it."', type: 'Creature — Goblin Warrior' }, 'Dropkick Bomber');
          viaHook = (gob.tempKw || []).indexOf('flying') >= 0;
        } catch (e) { viaHook = String(e.message || e); }
      }
      const n0 = g().you.bf.length;
      combatDamageTriggers(g().you, [gob], new Set([gob.id]));
      const sac = n0 - g().you.bf.length;
      T('Dropkick Bomber', anthem === 1 && (flying || viaHook === true) && sac === 1,
        { bonus: anthem, botones: opt, volar: flying, volarPorGancho: viaHook, sacrificado: sac, log: g().log.slice(-4).map(l => l.t) });
    } catch (e) { T('Dropkick Bomber', false, String(e.message || e)); }

    /* 8a · HAPHAZARD BOMBARDMENT — 4 de mira y una destrucción al final */
    try {
      fresh();
      for (let i = 0; i < 4; i++) perm('Combat Courier', g().ai);
      g().you.hand = ['Haphazard Bombardment'];
      const castOk = playFromHand(g().you, 0);
      const inPlay = g().you.bf.some(x => /Haphazard/i.test(nm(x)));
      const aimed = g().ai.bf.filter(x => (x.aim || 0) > 0).length;
      const hooks = (window.END_TURN_HOOKS || []).length;
      const start = g().ai.bf.length;
      (window.END_TURN_HOOKS || []).forEach(f => { try { f(g().you); } catch (e) { } });
      const left = g().ai.bf.length;
      const direct = window.BOMBARDMENT.endZap(g().you);
      T('Haphazard Bombardment', castOk && inPlay && aimed === 4 && left === start - 1,
        { lanzada: castOk, enCampo: inPlay, conMira: aimed, ganchos: hooks, rivalQueda: left, endZapDirecto: direct, rivalDespues: g().ai.bf.length, gy: g().ai.gy });
    } catch (e) { T('Haphazard Bombardment', false, String(e.message || e)); }

    /* 8b · BLAST ZONE — entra con carga; «＋X» pone más; la de {3} destruye */
    try {
      fresh();
      const bz = perm('Blast Zone');
      const victim = perm('Moon-Circuit Hacker', g().ai);   /* valor de maná 2 = carga final */
      renderBoard();
      const charge0 = bz.charge;
      const plus = document.querySelector('#jYouLand .bcard .rules-charge');
      if (plus) plus.click();
      /* el panel de X: la última opción es X = 1, así la carga queda en 2 */
      const xs = Array.from(document.querySelectorAll('#rulesPick .rpk-opts [data-i]'));
      if (xs.length) xs[xs.length - 1].click();
      const afterPush = bz.charge;
      /* el botón «＋X» gira la tierra (su coste lleva {T}), así que para probar
         la habilidad de {3} en el mismo turno se endereza a mano */
      bz.tapped = false;
      const btns = abilityButtons(bz);
      const opt = btns.map(b => b.textContent.trim() + ' · ' + (b.title || ''));
      const zap = btns.find(b => /sacrificar|sacrifice/i.test((b.title || '') + (b.textContent || '')));
      if (zap) { bz.tapped = false; zap.click(); }
      const dead = g().ai.bf.indexOf(victim) < 0;
      const direct = window.BOMBARDMENT.destroyByCharge(afterPush);
      T('Blast Zone', charge0 === 1 && !!plus && afterPush === 2 && !!zap && dead,
        { cargaAlEntrar: charge0, boton: !!plus, cargaDespues: afterPush, botones: opt, destruida: dead, destruyeDirecto: direct, quedan: g().ai.bf.length, log: g().log.slice(-4).map(l => l.t) });
    } catch (e) { T('Blast Zone', false, String(e.message || e)); }

    /* 9 · MAZMORRAS — venturar sin preguntar (el selector elige la primera) */
    try {
      fresh();
      const saved = window.RULES && window.RULES.picker;
      if (window.RULES) window.RULES.picker = (title, sub, items, cb) => cb(0);
      const ok = window.RULES_SETS7.venture(g().you);
      const st = window.RULES_SETS7.state(g().you);
      const room = st && st.room;
      const meta = document.getElementById('jYouMeta');
      for (let i = 0; i < 6; i++) { try { window.RULES_SETS7.venture(g().you); } catch (e) { } }
      const done = window.RULES_SETS7.state(g().you);
      if (window.RULES && saved !== undefined) window.RULES.picker = saved;
      T('Mazmorra', ok && !!room && !!done,
        { sala: room, despues: done && done.room, mazmorra: done && done.d, tabla: meta && /🗝/.test(meta.textContent), log: g().log.slice(-4).map(l => l.t) });
    } catch (e) { T('Mazmorra', false, String(e.message || e)); }

    /* 10 · INSTANTÁNEOS DE LA IA — responde a tu hechizo */
    try {
      fresh();
      g().ai.hand = ['Cast Down'];
      const prey = perm('Gristle Glutton');   /* Cast Down pide no legendaria */
      g().you.hand = ['Careful Cultivation'];
      renderBoard();
      const stack = window.__stackLayer;
      const cast = stack.cast(0, null);
      /* la pila resuelve con temporizadores: se le da un momento */
      await new Promise(r => setTimeout(r, 400));
      const n = stack.list().length;
      const aiLog = g().log.slice(-8).map(l => l.t);
      const responded = /responde/i.test(g().log.map(l => l.t).join(' ')) || n === 2;
      /* y la capa por su cuenta, sin depender de la prioridad de la pila */
      let manual = false;
      try { manual = window.AI_INSTANT.respond({ id: 999999, caster: 'you', name: 'Careful Cultivation' }); } catch (e) { manual = String(e.message || e); }
      T('Instantáneos de la IA', cast && responded && g().you.bf.indexOf(prey) < 0,
        { tuHechizo: cast, pila: n, log: aiLog, manoIA: g().ai.hand, presaMuerta: g().you.bf.indexOf(prey) < 0, respondeDirecto: manual, logDespues: g().log.slice(-3).map(l => l.t) });
      g().ai.hand = ['Cast Down'];
      const prey2 = perm('Gristle Glutton');
      try { window.AI_INSTANT.endStepCast(); } catch (e) { }
      await new Promise(r => setTimeout(r, 400));
      T('Instantáneos de la IA · final de turno', g().ai.hand.indexOf('Cast Down') < 0 && g().you.bf.indexOf(prey2) < 0,
        { manoIA: g().ai.hand, presaMuerta: g().you.bf.indexOf(prey2) < 0, log: g().log.slice(-4).map(l => l.t) });
    } catch (e) { T('Instantáneos de la IA', false, String(e.message || e)); }

    window.__mechStep = 'fin';
    window.__mechResult = { out, notes, diag };
    return window.__mechResult;
  };
})();
