/* ============================================================
   rules-bombardment · Haphazard Bombardment (DOM) y Blast Zone (WAR/BRO)
   ------------------------------------------------------------
   Las dos cartas tenían contadores y efectos que el motor no leía:

     · Haphazard Bombardment: al entrar debía poner un contador de
       mira en cuatro permanentes que no controlas y, al final de
       tu turno, destruir uno al azar si hay dos o más con mira.
     · Blast Zone: entra con un contador de carga; «{X}{X}, {T}:
       Put X charge counters on this land» no se podía activar
       (el motor no cobra {X} en habilidades) y «{3}, {T},
       Sacrifice this land: Destroy each nonland permanent with
       mana value equal to the number of charge counters» no hacía
       nada.

   Aproximaciones (anotadas en PLAN-REGLAS.md):
     - Los cuatro permanentes de la mira los elige la capa (los de
       más valor), sin preguntar.
     - El final de turno se ejecuta con el puente
       `END_TURN_HOOKS` de `rules_turnhook.js`, al empezar el turno
       siguiente, no en el paso final exacto.
     - Las habilidades con {X} de Blast Zone usan un botón propio
       con el selector de X; el maná se paga con `payMana`.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-bombardment 1';
  const low = s => String(s == null ? '' : s).toLowerCase();
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const nameOf = x => { try { return cardName(x && x.card ? x.card : x); } catch (e) { return (x && (x.name || (x.card && x.card.name))) || ''; } };
  const other = P => (P === G.you ? G.ai : G.you);
  /* nombre inglés de la carta, además del que se pinta en la mesa (que puede
     estar traducido): con CLANG=es, `nameOf` da «Zona de explosión» */
  const enName = x => String((x && (x.card ? x.card.name : x.name)) || '');
  const named = (x, rx) => rx.test(enName(x)) || rx.test(nameOf(x));

  try {
    if (typeof I18N === 'object' && I18N) {
      Object.assign(I18N.es, {
        'rbm.aim': 'Contador de mira en {c}.',
        'rbm.zap': 'Bombardeo fortuito: se destruye {c}.',
        'rbm.charge': 'Blast Zone: {n} contador(es) de carga.',
        'rbm.xcost': 'Blast Zone: elige X (cuesta {2X} maná).',
        'rbm.xsub': 'X contadores de carga más.'
      });
      Object.assign(I18N.en, {
        'rbm.aim': 'Aim counter on {c}.',
        'rbm.zap': 'Haphazard Bombardment destroys {c}.',
        'rbm.charge': 'Blast Zone: {n} charge counter(s).',
        'rbm.xcost': 'Blast Zone: choose X (costs {2X} mana).',
        'rbm.xsub': 'X more charge counters.'
      });
      Object.assign(I18N.fr, {
        'rbm.aim': 'Marqueur de visée sur {c}.',
        'rbm.zap': 'Bombardement hasardeux détruit {c}.',
        'rbm.charge': 'Blast Zone : {n} marqueur(s) de charge.',
        'rbm.xcost': 'Blast Zone : choisissez X (coûte {2X} maná).',
        'rbm.xsub': 'X marqueurs de charge de plus.'
      });
    }
  } catch (e) {}

  function valOfX(x) {
    if (typeof valOf === 'function') { try { return valOf(x); } catch (e) {} }
    return Number((x && x.card && x.card.cmc) || 0);
  }

  function destroyPerm(P, perm) {
    if (typeof killPermanent === 'function') {
      try { if (killPermanent(P, perm)) return true; } catch (e) {}
    }
    if (!P || (P.bf || []).indexOf(perm) < 0) return false;
    P.bf = P.bf.filter(y => y !== perm);
    P.bf.forEach(y => { if (y.equipTo === perm.id) y.equipTo = null; });
    if (!perm.token && P.gy) P.gy.push(perm.name);
    return true;
  }

  /* ============================================================
     1 · HAPHAZARD BOMBARDMENT
     ============================================================ */
  const BOMB = /haphazard bombardment/i;

  /* permanentes del rival que la carta puede marcar */
  function aimTargets(P) {
    return ((P && P.bf) || []).filter(x => x && x.card &&
      !/enchantment/i.test(String(x.card.type || '')))
      .sort((a, b) => valOfX(b) - valOfX(a));
  }

  function placeAim(P, n) {
    const pool = aimTargets(P).slice(0, Math.max(0, n));
    pool.forEach(x => {
      x.aim = (x.aim || 0) + 1;
      log(T('rbm.aim', { c: nameOf(x) }), who(P));
    });
    try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
    return pool.length;
  }

  /* final de tu turno: dos o más con mira en la mesa rival → una al azar */
  function endZap(P) {
    if (!P || !(P.bf || []).some(x => x.card && named(x, BOMB))) return 0;
    const foe = other(P);
    const pool = ((foe && foe.bf) || []).filter(x => x && (x.aim || 0) > 0);
    if (pool.length < 2) return 0;
    const victim = pool[Math.floor(Math.random() * pool.length)];
    destroyPerm(foe, victim);
    log(T('rbm.zap', { c: nameOf(victim) }), who(P));
    try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
    return 1;
  }

  if (Array.isArray(window.END_TURN_HOOKS)) {
    window.END_TURN_HOOKS.push(P => { try { endZap(P); } catch (e) {} });
  }

  /* ============================================================
     2 · BLAST ZONE
     ============================================================ */
  const ZONE = /blast zone/i;

  /* «{X}{X}» con X ya elegido: cuesta 2X genérico */
  function xCost(x) { return '{' + (2 * Math.max(0, x | 0)) + '}'; }

  if (typeof instantiate === 'function') {
    const instBase = instantiate;
    instantiate = function (name, token, deck) {
      const perm = instBase.apply(this, arguments);
      try {
        if (perm && perm.card && /enters with a charge counter/i.test(enText(perm.card))) {
          perm.charge = (perm.charge || 0) + 1;
        }
      } catch (e) {}
      return perm;
    };
  }

  /* «Destroy each nonland permanent with mana value equal to the number of
     charge counters on this land.» Los contadores se leen del permanente que
     dispara; si la habilidad ya lo sacrificó, del valor guardado al activar. */
  let pendingCharge = null;

  function destroyByCharge(n) {
    const pool = [];
    [G.you, G.ai].forEach(Q => (Q.bf || []).forEach(x => {
      if (!x || !x.card) return;
      if (x.card.land || /\bland\b/i.test(String(x.card.type || ''))) return;
      if ((Number(x.card.cmc) || 0) !== n) return;
      pool.push([Q, x]);
    }));
    pool.forEach(([Q, x]) => destroyPerm(Q, x));
    return pool.length;
  }

  /* La habilidad de {3} se sacrifica a sí misma, así que al resolver ya no
     queda el permanente del que leer los contadores: se guardan al activarla,
     por el gancho de habilidades del motor (`window.ABILITY_HOOKS`). */
  if (typeof window !== 'undefined') {
    (window.ABILITY_HOOKS = window.ABILITY_HOOKS || []).push((P, perm, a) => {
      try {
        if (!perm || !a) return;
        if (named(perm, ZONE) && /charge counters on this (?:land|permanent)/i.test(String(a.eff || ''))) {
          pendingCharge = (perm.charge || 0);
        }
      } catch (e) {}
    });
  }

  /* ---------- gancho de texto ---------- */
  const aplBase = applySpell;
  applySpell = function (P, card, srcName, quiet) {
    if (!P || !card) return aplBase.apply(this, arguments);
    const text = enText(card);

    /* mira (Haphazard Bombardment, al entrar) */
    if (/put an aim counter on each of them/i.test(text)) {
      const n = (/choose (two|three|four|\d+)/i.exec(text) || [])[1];
      const many = /^\d+$/.test(String(n || '')) ? +n : ({ two: 2, three: 3, four: 4 }[low(n)] || 4);
      placeAim(other(P), many);
      return true;
    }

    /* destrucción por contadores de carga (Blast Zone) */
    if (/destroy each nonland permanent with mana value equal to the number of charge counters/i.test(text)) {
      const src = (P.bf || []).find(x => x && x.card && named(x, ZONE));
      const n = src ? (src.charge || 0) : (pendingCharge || 0);
      destroyByCharge(n);
      return true;
    }

    return aplBase.apply(this, arguments);
  };

  /* ---------- botón «{X}{X}, {T}: put X charge counters» ---------- */
  function chargeButton(P, perm) {
    if (!perm || !perm.card || !named(perm, ZONE) || perm.tapped) return;
    if (!(G.turn === 'you' && (G.phase === 'main1' || G.phase === 'main2'))) return;
    /* las tierras se pintan en `#jYouLand`, no en `#jYouBf` */
    const el = document.querySelector(`#jYouBf .bcard[data-perm="${perm.id}"], #jYouLand .bcard[data-perm="${perm.id}"]`);
    if (!el || el.querySelector('.rules-charge')) return;
    const b = document.createElement('button');
    b.className = 'rules-charge';
    b.type = 'button';
    b.textContent = '＋X';
    b.title = T('rbm.xcost');
    b.onclick = ev => {
      ev.preventDefault(); ev.stopPropagation();
      const wasT = perm.tapped;
      perm.tapped = true;                       /* el propio {T} */
      const max = 4;
      const opts = [];
      for (let x = max; x >= 1; x--) {
        const ok = (typeof canPay === 'function') && canPay(P, costOf({ mana: xCost(x) }), 0);
        opts.push({ label: `X = ${x} · ${xCost(x)}`, dis: !ok });
      }
      perm.tapped = wasT;
      const useX = x => {
        if (perm.tapped) return;
        perm.tapped = true;
        const paid = (typeof payMana === 'function') && payMana(P, costOf({ mana: xCost(x) }), 0);
        if (!paid) { perm.tapped = false; return; }
        perm.charge = (perm.charge || 0) + x;
        log(T('rbm.charge', { n: perm.charge }), who(P));
        try { renderBoard(); } catch (e) {}
      };
      const pk = (window.RULES && typeof window.RULES.picker === 'function') ? window.RULES.picker
        : (typeof picker === 'function' ? picker : null);
      if (pk && P === G.you && !(typeof autoPilot === 'function' && autoPilot())) {
        pk(T('rbm.xcost'), T('rbm.xsub'), opts, i => {
          const x = max - i;
          if (opts[i] && !opts[i].dis) useX(x);
        });
      } else {
        const i = opts.findIndex(o => !o.dis);
        if (i >= 0) useX(max - i);
      }
    };
    el.appendChild(b);
  }

  if (typeof renderBoard === 'function') {
    const rbBase = renderBoard;
    renderBoard = function () {
      const r = rbBase.apply(this, arguments);
      try {
        if (G && G.you) (G.you.bf || []).forEach(x => chargeButton(G.you, x));
      } catch (e) {}
      return r;
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.BOMBARDMENT = { version: VERSION, aimTargets, placeAim, endZap, xCost, destroyByCharge, destroyPerm };
})();
