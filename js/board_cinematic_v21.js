/* Herald v22 · capa cinematográfica: vuelos de invocación, embestidas de combate y ráfagas de maná.
   Solo OBSERVA acciones del motor ya resueltas (playFromHand / resolveCombat). Las reglas y el
   estado siguen mandando: si algo de aquí falla, el resultado del motor se devuelve igual.

   Principios:
   · Todo vive en #heraldCineFX, fuera del DOM del tablero, así que renderBoard() no lo interrumpe.
   · Las posiciones se capturan ANTES de llamar al motor (el DOM se reconstruye durante la acción).
   · El combate anima copias («fantasmas») de las cartas, no los nodos originales, que pueden morir.
   · Calidad adaptable: tope de efectos simultáneos, chispas reutilizadas y bajada automática si hay lag. */
(() => {
  'use strict';
  if (window.__HERALD_CINEMATIC_V21__) return;
  window.__HERALD_CINEMATIC_V21__ = true;

  /* ---------- utilidades ---------- */
  const $ = (s, root = document) => root.querySelector(s);
  const mq = q => (window.matchMedia ? window.matchMedia(q) : { matches: false });
  const reducedMQ = mq('(prefers-reduced-motion: reduce)');
  const centre = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

  /* `const G` del motor vive en el ámbito léxico global de un script clásico: NO es window.G.
     Hay que leerlo por su nombre desnudo (con window.G el módulo veía siempre `undefined`). */
  const game = () => { try { return typeof G !== 'undefined' ? G : null; } catch (e) { return null; } };

  const COLORS = { W: '#f7e8ad', U: '#55c8ff', B: '#b38be8', R: '#ff754f', G: '#7cdb83', C: '#d8e1eb' };
  function palette(card) {
    const raw = [].concat((card && card.ci) || [], (card && card.prod) || []);
    String((card && (card.mana || card.mana_cost)) || '').replace(/\{([^}]+)\}/g, (m, s) => { (s.match(/[WUBRGC]/g) || []).forEach(k => raw.push(k)); return m; });
    const seen = [...new Set(raw.map(k => String(k).toUpperCase()).filter(k => COLORS[k]))];
    return (seen.length ? seen : ['C']).slice(0, 3).map(k => COLORS[k]);
  }

  /* ---------- rendimiento ---------- */
  const TIERS = {
    low:  { sparks: 4,  rings: 1, glow: false, shake: false, max: 3 },
    mid:  { sparks: 8,  rings: 2, glow: true,  shake: true,  max: 6 },
    high: { sparks: 14, rings: 2, glow: true,  shake: true,  max: 10 }
  };
  const ORDER = ['low', 'mid', 'high'];
  function detectTier() {
    try { const o = localStorage.getItem('herald.fx'); if (o === 'off' || TIERS[o]) return o; } catch (e) {}
    const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    if (mem <= 2 || cores <= 2) return 'low';
    if (mq('(pointer: coarse)').matches || mem <= 4 || cores <= 4) return 'mid';
    return 'high';
  }
  let tier = detectTier();
  /* v23: la calidad se publica en <html data-hfx> para que el CSS apague lo ambiental (flotado, pulsos, brillos)
     en calidad media/baja. js/board_perf_v23.js la vigila durante la partida. */
  const publish = () => { try { document.documentElement.setAttribute('data-hfx', tier); } catch (e) {} };
  publish();
  const enabled = () => tier !== 'off' && !reducedMQ.matches && !document.hidden;
  /* Si table_fx (botón «Animaciones») ya vuela las cartas y hace la embestida, esta capa
     aporta solo el choque (destello, sacudida, chispas) y no crea una segunda copia. */
  const tfxLive = () => { try { return !!(window.TableFX && typeof window.TableFX.live === 'function' && window.TableFX.live()); } catch (e) { return false; } };
  const Q = () => TIERS[tier] || TIERS.mid;
  let active = 0;                       /* efectos vivos ahora mismo */
  const slot = () => { if (active >= Q().max) return false; active++; return true; };
  const free = () => { active = Math.max(0, active - 1); };

  /* Si el navegador va justo (mediana de frame > 34 ms) bajamos un escalón de calidad. */
  let sampling = false;
  function watchFps() {
    if (sampling || tier === 'low' || tier === 'off') return;
    sampling = true;
    const dts = []; let last = 0, n = 0;
    (function tick(t) {
      if (last) dts.push(t - last);
      last = t;
      if (++n < 26) return requestAnimationFrame(tick);
      sampling = false;
      dts.sort((a, b) => a - b);
      if (dts[dts.length >> 1] > 34 && ORDER.indexOf(tier) > 0) { tier = ORDER[ORDER.indexOf(tier) - 1]; publish(); }
    })(performance.now());
  }

  /* ---------- capa, cartas ocultas y chispas reutilizables ---------- */
  function layer() {
    let el = $('#heraldCineFX');
    if (!el) { el = document.createElement('div'); el.id = 'heraldCineFX'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
    return el;
  }
  const permEl = id => document.querySelector('#jTable .bcard[data-perm="' + id + '"]');
  /* La carta real se oculta mientras su copia anima. Cada ocultación lleva un temporizador de
     seguridad: pase lo que pase, la carta vuelve a verse. */
  function hide(id, ms) { const el = permEl(id); if (el) { el.classList.add('hc-pending'); setTimeout(() => restore(id), ms || 1600); } }
  function restore(id) { const el = permEl(id); if (el) el.classList.remove('hc-pending'); }

  const pool = [];
  function takeBurst() {
    let n = pool.pop();
    if (n) return n;
    n = document.createElement('div'); n.className = 'hc-burst';
    const core = document.createElement('b'); core.className = 'hc-core'; n.appendChild(core);
    for (let i = 0; i < 2; i++) { const r = document.createElement('u'); r.className = 'hc-ring'; n.appendChild(r); }
    for (let i = 0; i < 14; i++) { const s = document.createElement('i'); s.className = 'hc-spark'; n.appendChild(s); }
    return n;
  }
  function burst(x, y, colors, kind) {
    if (!enabled() || !slot()) return;
    const q = Q(), big = kind === 'impact', node = takeBurst(), k = big ? 1.5 : 1;
    node.style.left = x + 'px'; node.style.top = y + 'px';
    node.style.setProperty('--hc-a', colors[0]); node.style.setProperty('--hc-b', colors[1] || colors[0]); node.style.setProperty('--hc-c', colors[2] || colors[0]);
    layer().appendChild(node);
    const kids = node.children, anims = [], C = 'translate(-50%,-50%) ';
    anims.push(kids[0].animate([{ opacity: 0, transform: C + 'scale(.2)' }, { opacity: 1, transform: C + 'scale(' + 2.2 * k + ')', offset: .22 }, { opacity: 0, transform: C + 'scale(' + 4.6 * k + ')' }], { duration: 560, easing: 'cubic-bezier(.15,.7,.25,1)' }));
    for (let i = 0; i < 2; i++) {
      const ring = kids[1 + i], on = i < q.rings;
      ring.style.display = on ? '' : 'none';
      if (on) anims.push(ring.animate([{ opacity: .95, transform: C + 'scale(.25)' }, { opacity: 0, transform: C + 'scale(' + (3.8 + i * 1.6) * k + ')' }], { duration: 560 + i * 90, delay: i * 70, easing: 'ease-out', fill: 'backwards' }));
    }
    const nSp = Math.max(1, Math.round(q.sparks * (big ? 1 : .8)));
    for (let i = 0; i < 14; i++) {
      const sp = kids[3 + i];
      if (i >= nSp) { sp.style.display = 'none'; continue; }
      sp.style.display = '';
      const a = Math.PI * 2 * i / nSp + (Math.random() - .5) * .3, d = (26 + Math.random() * 46) * k;
      anims.push(sp.animate([{ opacity: 1, transform: C + 'scale(1)' }, { opacity: 0, transform: 'translate(calc(-50% + ' + Math.cos(a) * d + 'px),calc(-50% + ' + Math.sin(a) * d + 'px)) scale(.1)' }], { duration: 480 + Math.random() * 120, delay: Math.random() * 60, easing: 'cubic-bezier(.1,.75,.2,1)', fill: 'backwards' }));
    }
    let done = false;
    const release = () => { if (done) return; done = true; node.remove(); if (pool.length < 8) pool.push(node); free(); };
    Promise.all(anims.map(a => a.finished)).then(release, release);
    setTimeout(release, 1100);
    watchFps();
  }

  /* temblor sutil de la mesa con la propiedad `translate` (no pisa `transform` ni usa filter) */
  function shake(power) {
    const t = $('#jTable');
    if (!t || !enabled() || !Q().shake || !t.animate) return;
    const a = Math.min(5, 1.5 + power * .5);
    t.animate([{ translate: '0 0' }, { translate: (-a) + 'px ' + (a * .5) + 'px', offset: .2 }, { translate: (a * .7) + 'px ' + (-a * .4) + 'px', offset: .5 }, { translate: '0 0' }], { duration: 240, easing: 'ease-out' });
  }

  /* luz ambiental: capa propia con gradiente radial, en vez de filter sobre toda la mesa */
  function flash(x, y, color) {
    if (!enabled() || !Q().glow) return;
    const f = document.createElement('div'); f.className = 'hc-flash';
    f.style.background = 'radial-gradient(circle at ' + x + 'px ' + y + 'px,' + color + 'aa 0,' + color + '33 22%,transparent 55%)';
    layer().appendChild(f);
    const a = f.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
    a.finished.then(() => f.remove(), () => f.remove());
    setTimeout(() => f.remove(), 900);
  }

  /* ---------- imágenes y copias ---------- */
  function imgOf(card, el) {
    const im = el && el.querySelector && el.querySelector('img');
    if (im && im.src) return im.src;
    try { return typeof cardImg === 'function' && card ? cardImg(card) : ''; } catch (e) { return ''; }
  }
  const backOf = el => { try { const b = el && getComputedStyle(el).backgroundImage; return b && b !== 'none' ? b : ''; } catch (e) { return ''; } };

  function makeGhost(rect, src, colors, opts) {
    opts = opts || {};
    const g = document.createElement('div'); g.className = 'hc-flight';
    const front = document.createElement('div'); front.className = 'hc-face';
    if (src) { const im = document.createElement('img'); im.src = src; im.alt = ''; im.decoding = 'async'; front.appendChild(im); }
    else front.textContent = opts.label || '✦';
    g.appendChild(front);
    if (opts.back !== undefined) {
      const b = document.createElement('div'); b.className = 'hc-face hc-back';
      if (opts.back) b.style.backgroundImage = opts.back;
      g.appendChild(b);
    }
    g.style.setProperty('--hc-a', colors[0]); g.style.setProperty('--hc-b', colors[1] || colors[0]);
    g.style.left = rect.left + 'px'; g.style.top = rect.top + 'px';
    g.style.width = rect.width + 'px'; g.style.height = rect.height + 'px';
    return g;
  }
  function makeShadow(rect) {
    const s = document.createElement('div'); s.className = 'hc-shadow';
    s.style.left = (rect.left + rect.width / 2) + 'px'; s.style.top = (rect.top + rect.height * .9) + 'px'; s.style.width = rect.width + 'px';
    return s;
  }

  /* ---------- invocación: la carta vuela de la mano al campo ---------- */
  async function flyCard(o) {
    if (!enabled() || !o.from || !o.from.width || !slot()) { restore(o.permId); return; }
    let ghost, shadow;
    try {
      const a = o.from, t0 = permEl(o.permId), b = t0 && t0.getBoundingClientRect();
      if (!b || !b.width) return;
      const A = centre(a), B = centre(b), dx = B.x - A.x, dy = B.y - A.y;
      const dist = Math.hypot(dx, dy), end = Math.max(.35, Math.min(1.6, b.width / a.width));
      const dur = Math.round(560 + Math.min(260, dist * .22));
      ghost = makeGhost(a, o.src, o.colors, o.faceDown ? { back: o.back || '', label: o.label } : { label: o.label });
      const L = layer(); L.appendChild(ghost);
      if (Q().glow) { shadow = makeShadow(a); L.appendChild(shadow); }
      /* Sin `filter`/`opacity` en el vuelo: aplanarían preserve-3d y romperían el giro. */
      const anim = ghost.animate([
        { transform: 'translate3d(0,0,0) rotateY(' + (o.faceDown ? 180 : 0) + 'deg) rotateZ(0) scale(1)', easing: 'cubic-bezier(.2,.7,.3,1)' },                  /* sube: decelera */
        { transform: 'translate3d(' + dx * .5 + 'px,' + (dy * .5 - 70 - dist * .06) + 'px,110px) rotateY(0deg) rotateZ(-7deg) rotateX(12deg) scale(' + end * 1.25 + ')', offset: .52, easing: 'cubic-bezier(.55,0,.85,.45)' }, /* cae: acelera */
        { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) rotateY(0deg) rotateZ(0) rotateX(0) scale(' + end + ')' }
      ], { duration: dur, fill: 'forwards' });
      if (shadow) shadow.animate([
        { transform: 'translate(-50%,0) scale(1)', opacity: .5 },
        { transform: 'translate(calc(-50% + ' + dx * .5 + 'px),' + dy * .5 + 'px) scale(' + end * .7 + ')', opacity: .2, offset: .52 },
        { transform: 'translate(calc(-50% + ' + dx + 'px),' + dy + 'px) scale(' + end + ')', opacity: .55 }
      ], { duration: dur, fill: 'forwards' });
      watchFps();
      await anim.finished.catch(() => {});
      /* aterrizaje: se vuelve a medir, el tablero pudo recolocarse durante el vuelo */
      const fin = permEl(o.permId), r = fin ? fin.getBoundingClientRect() : b, c = centre(r);
      restore(o.permId);
      if (fin && fin.animate) { try { fin.animate([{ scale: 1.14 }, { scale: .97, offset: .5 }, { scale: 1 }], { duration: 260, easing: 'ease-out' }); } catch (e) {} }
      burst(c.x, r.bottom - r.height * .12, o.colors, 'summon');
      shake(1.5); flash(c.x, c.y, o.colors[0]);
    } catch (e) {
    } finally {
      restore(o.permId);
      if (ghost) ghost.remove();
      if (shadow) shadow.remove();
      free();
    }
  }

  /* ---------- hechizo: orbe de energía desde la mano al centro de la mesa ---------- */
  async function castSpell(from, colors) {
    const table = $('#jTable');
    if (!enabled() || !table) return;
    const tr = table.getBoundingClientRect(), T = { x: tr.left + tr.width / 2, y: tr.top + tr.height * .48 };
    if (from && from.width && slot()) {
      const S = centre(from), orb = document.createElement('div'); orb.className = 'hc-orb';
      orb.style.setProperty('--hc-a', colors[0]); orb.style.setProperty('--hc-b', colors[1] || colors[0]);
      orb.style.left = S.x + 'px'; orb.style.top = S.y + 'px';
      layer().appendChild(orb);
      try {
        const dx = T.x - S.x, dy = T.y - S.y;
        const a = orb.animate([
          { transform: 'translate(-50%,-50%) scale(.4)', opacity: .9 },
          { transform: 'translate(calc(-50% + ' + dx * .6 + 'px),calc(-50% + ' + (dy * .6 - 40) + 'px)) scale(1.3)', opacity: 1, offset: .6 },
          { transform: 'translate(calc(-50% + ' + dx + 'px),calc(-50% + ' + dy + 'px)) scale(.8)', opacity: .9 }
        ], { duration: 420, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' });
        await a.finished.catch(() => {});
      } finally { orb.remove(); free(); }
    }
    burst(T.x, T.y, colors, 'spell');
    flash(T.x, T.y, colors[0]);
    shake(2);
  }

  /* aterrizaje de una carta que ya movió table_fx: solo el golpe visual en su casilla */
  function landFx(permId, colors) {
    const fin = permEl(permId);
    if (!fin) return;
    const r = fin.getBoundingClientRect(), c = centre(r);
    if (!r.width) return;
    burst(c.x, r.bottom - r.height * .12, colors, 'summon');
    shake(1.5); flash(c.x, c.y, colors[0]);
  }

  /* ---------- gancho: lanzar / invocar ---------- */
  function installCastHook() {
    const base = window.playFromHand;
    if (typeof base !== 'function') return false;
    window.playFromHand = function (P, idx, asCommander) {
      let snap = null;
      try {
        const Gs = game();
        if (Gs && enabled()) {
          const isAI = P === Gs.ai;
          const name = asCommander ? (P.cmd && P.cmd.name) : (P.hand && P.hand[idx]);
          const source = asCommander ? $('#jCmd')
            : (isAI ? $('#jAiHand .bcard:nth-child(' + (Number(idx) + 1) + ')') : $('#jYouHand [data-hand="' + idx + '"]'));
          const card = name && typeof cardOfSafe === 'function' ? cardOfSafe(name) : null;
          if (card && !card.land) {
            snap = {
              card, isAI,
              from: source ? source.getBoundingClientRect() : null,   /* ANTES de que el motor repinte */
              src: imgOf(card, isAI ? null : source),
              back: isAI ? backOf(source) : '',
              before: new Set((P.bf || []).map(p => p.id)),
              colors: palette(card)
            };
          }
        }
      } catch (e) { snap = null; }

      const ok = base.apply(this, arguments);       /* el motor decide; esto solo mira */

      if (ok && snap) {
        try {
          /* permanente nuevo con el nombre de la carta lanzada (criaturas, artefactos, etc.);
             los permanentes que no son la carta (fichas del ETB) no cuentan */
          const perm = (P.bf || []).find(p => !snap.before.has(p.id) && p.card && !p.card.land && p.card.name === snap.card.name);
          if (perm && permEl(perm.id)) {
            if (tfxLive()) {
              /* table_fx ya vuela la carta: aquí solo el choque al aterrizar */
              setTimeout(() => { try { landFx(perm.id, snap.colors); } catch (e) {} }, 420);
            } else {
              hide(perm.id);                          /* la carta real aparece cuando aterriza el vuelo */
              flyCard({ from: snap.from, src: snap.src, back: snap.back, faceDown: snap.isAI, permId: perm.id, colors: snap.colors, label: snap.card.name });
            }
          } else {
            castSpell(snap.from, snap.colors);
          }
        } catch (e) {}
      }
      return ok;
    };
    return true;
  }

  /* ---------- combate: se animan copias, el DOM original puede desaparecer ---------- */
  function snapCombat(atkP, defP, attackers, blocks) {
    const Gs = game();
    if (!Gs || !enabled() || !$('#jTable') || !attackers || !attackers.length) return null;
    const rows = [];
    attackers.forEach(a => {
      const el = permEl(a.id); if (!el) return;
      const ids = [].concat(blocks && blocks[a.id] != null ? blocks[a.id] : []);
      const bl = ids.map(id => {
        const b = (defP.bf || []).find(x => x.id === id), be = b && permEl(b.id);
        return be ? { perm: b, rect: be.getBoundingClientRect(), src: imgOf(b.card, be) } : null;
      }).filter(Boolean);
      let pw = 0; try { pw = typeof pwOf === 'function' ? pwOf(a) : 0; } catch (e) {}
      rows.push({ perm: a, rect: el.getBoundingClientRect(), src: imgOf(a.card, el), colors: palette(a.card), power: pw, blockers: bl });
    });
    if (!rows.length) return null;
    const lifeSel = defP === Gs.you ? '#jLifeYou' : (defP === Gs.ai ? '#jLifeAi' : null);
    const lifeEl = lifeSel && $(lifeSel);
    return { rows, defLife: defP.life, lifeRect: lifeEl ? lifeEl.getBoundingClientRect() : null };
  }

  async function strike(r, target, outcome, fxOnly) {
    if (!fxOnly && !slot()) { restore(r.perm.id); return; }
    let ghost;
    try {
      const A = centre(r.rect), v = { x: target.x - A.x, y: target.y - A.y };
      const len = Math.hypot(v.x, v.y) || 1, k = Math.max(.55, Math.min(.86, (len - r.rect.height * .45) / len));
      const dur = 640;
      const impact = () => {                                /* instante del impacto */
        burst(A.x + v.x * k, A.y + v.y * k, r.colors, 'impact');
        shake(Math.min(6, r.power || 2));
        outcome.blockers.forEach(b => dissolveOrJolt(b, v, fxOnly));
      };
      if (fxOnly) {                                         /* table_fx embiste con su copia: aquí solo el choque */
        setTimeout(impact, dur * .52);
        return;
      }
      ghost = makeGhost(r.rect, r.src, r.colors, { label: r.perm.card && r.perm.card.name });
      layer().appendChild(ghost);
      const T0 = 'translate3d(0,0,0) scale(1)';
      const wind = 'translate3d(' + -v.x * .05 + 'px,' + -v.y * .05 + 'px,0) scale(.96)';
      const hitAt = 'translate3d(' + v.x * k + 'px,' + v.y * k + 'px,60px) rotateX(14deg) scale(1.14)';
      const frames = outcome.attackerDied
        ? [{ transform: T0, opacity: 1, easing: 'ease-out' }, { transform: wind, opacity: 1, offset: .22, easing: 'cubic-bezier(.5,0,.9,.4)' },
           { transform: hitAt, opacity: 1, offset: .5 }, { transform: hitAt, opacity: 1, offset: .62 },
           { transform: 'translate3d(' + v.x * (k - .04) + 'px,' + v.y * (k - .04) + 'px,0) scale(.8) rotateZ(6deg)', opacity: 0 }]
        : [{ transform: T0, easing: 'ease-out' }, { transform: wind, offset: .22, easing: 'cubic-bezier(.5,0,.9,.4)' },
           { transform: hitAt, offset: .5 }, { transform: hitAt, offset: .6, easing: 'cubic-bezier(.2,.7,.3,1)' }, { transform: T0 }];
      const anim = ghost.animate(frames, { duration: dur, fill: 'forwards' });
      setTimeout(impact, dur * .52);
      await anim.finished.catch(() => {});
    } catch (e) {
    } finally {
      if (ghost) ghost.remove();
      if (!fxOnly) { restore(r.perm.id); free(); }
    }
  }
  /* bloqueador: si murió se deshace en una copia; si sobrevive, sacudida del nodo real */
  function dissolveOrJolt(b, dir, fxOnly) {
    try {
      if (b.died) {
        if (fxOnly) return;                                  /* table_fx ya lleva su copia al cementerio */
        if (!slot()) return;
        const g = makeGhost(b.rect, b.src, [COLORS.C], {});
        layer().appendChild(g);
        const a = g.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.06) rotateZ(' + (dir.x >= 0 ? 4 : -4) + 'deg)', opacity: .85, offset: .3 }, { transform: 'scale(.82) translateY(10px)', opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' });
        const end = () => { g.remove(); free(); };
        a.finished.then(end, end);
      } else {
        const el = permEl(b.perm.id), len = Math.hypot(dir.x, dir.y) || 1;
        if (el && el.animate) el.animate([{ translate: '0 0' }, { translate: (dir.x / len * 7) + 'px ' + (dir.y / len * 7) + 'px', offset: .3 }, { translate: '0 0' }], { duration: 300, easing: 'ease-out' });
      }
    } catch (e) {}
  }

  function playCombat(snap, atkP, defP) {
    const lost = Math.max(0, snap.defLife - defP.life);
    const owner = window.HeraldDomain
      ? window.HeraldDomain.combatAnimationOwner(tfxLive())
      : (tfxLive() ? 'table' : 'cinematic');
    const fxOnly = owner === 'table';
    const T = snap.lifeRect ? centre(snap.lifeRect) : (() => { const t = $('#jTable').getBoundingClientRect(); return { x: t.left + t.width / 2, y: t.top + t.height / 2 }; })();
    snap.rows.forEach((r, i) => {
      r.blockers.forEach(b => { b.died = !(defP.bf || []).includes(b.perm); });
      const outcome = { attackerDied: !(atkP.bf || []).includes(r.perm), blockers: r.blockers };
      const target = r.blockers.length ? centre(r.blockers[0].rect) : T;
      if (!fxOnly) hide(r.perm.id, 1600 + snap.rows.length * 110);       /* el nodo real vuelve a verse al terminar la copia */
      setTimeout(() => strike(r, target, outcome, fxOnly), i * 110);
    });
    if (lost > 0 && snap.lifeRect) setTimeout(() => burst(T.x, T.y, [COLORS.R, '#fff'], 'impact'), 420 + Math.min(300, snap.rows.length * 110));
  }

  function installCombatHook() {
    const base = window.resolveCombat;
    if (typeof base !== 'function') return false;
    window.resolveCombat = function (atkP, defP, attackers, blocks) {
      let snap = null;
      try { snap = snapCombat(atkP, defP, attackers, blocks); } catch (e) { snap = null; }
      const result = base.apply(this, arguments);   /* el motor resuelve y repinta aquí */
      if (snap) { try { playCombat(snap, atkP, defP); } catch (e) {} }
      return result;
    };
    return true;
  }

  /* ---------- arranque ---------- */
  /* Un indicador propio (no una marca en la función): si otro parche envuelve la nuestra,
     seguimos sabiendo que ya estamos instalados y no animamos dos veces. */
  const done = { cast: false, combat: false };
  let tries = 0;
  function boot() {
    if (!done.cast) done.cast = installCastHook();
    if (!done.combat) done.combat = installCombatHook();
    if ((!done.cast || !done.combat) && ++tries < 60) setTimeout(boot, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  window.addEventListener('load', boot, { once: true });

  /* consola: HeraldFX.quality('low'|'mid'|'high'|'off') · HeraldFX.status() */
  window.HeraldFX = {
    quality(q, persist) { if (q === 'off' || TIERS[q]) { tier = q; publish(); if (persist !== false) { try { localStorage.setItem('herald.fx', q); } catch (e) {} } } return tier; },
    status() { return { tier, active, reduced: reducedMQ.matches, cast: done.cast, combat: done.combat }; }
  };
})();
