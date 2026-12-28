/* ============================================================
   rules-core · reglas de carta que faltaban
   ------------------------------------------------------------
   Capa autocontenida (no depende de otras capas) que envuelve
   funciones del motor para añadir:

     1. sacrificio: efectos («sacrifice a creature», edictos,
        «each player sacrifices»), costes adicionales al lanzar
        y habilidades activadas con coste de sacrificio.
     2. scry y surveil de verdad: se miran las N de arriba y el
        jugador elige qué queda arriba y qué va al fondo (o al
        cementerio); la IA usa una heurística de tierras.
     3. destreza (prowess): +1/+1 a cada criatura con destreza al
        lanzar un hechizo que no sea criatura, hasta el final del
        turno.
     4. «enters tapped» al crear el permanente.

   Lo que NO cubre todavía: destello (el motor juega por turnos) y el coste
   con X (esos hechizos se lanzan por otra vía).

   5. Protección DEBT completa, prevención de daño, modos («Choose one — • …»)
      y copias de hechizo/permanente (30-11-2026), con la clase de Forge de
      referencia en cada bloque.

   6. Restricciones estáticas (3.5): «can't cast» (Rule of Law, Nullhide Ferox,
      Lavinia, Yuriko y las condiciones del propio hechizo) y «can't lose the
      game» (Herald of Eternal Dawn, Lich's Mastery).

   Todo se puede desactivar borrando este bloque. Cada versión deja
   copia del HTML en tmp/versions/.
   ============================================================ */
(() => {
  if (typeof G === 'undefined' || typeof applySpell !== 'function') return;

  const VERSION = 'rules-core 3.7';
  const low = s => String(s == null ? '' : s).toLowerCase();
  /* El reglamento se interpreta SIEMPRE en inglés. Scryfall guarda el texto de
     reglas en `oracle` (inglés) y la capa guarda la copia explícita en `en`;
     la versión impresa traducida (es/fr) vive aparte, en `LOC[*].text`, y solo
     sirve para mostrar la carta. Aquí nunca se lee `text`. */
  const enText = c => String((c && (c.en || c.oracle_en || c.oracle)) || '');
  const T = (k, v) => { try { return typeof t === 'function' ? t(k, v) : k; } catch (e) { return k; } };
  const log = (txt, who) => { try { logLine(txt, who); } catch (e) {} };
  const who = P => (P && P === G.you ? 'you' : 'ai');
  const cardNameOf = c => { try { return cardName(c); } catch (e) { return (c && c.name) || ''; } };

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N && I18N.es) {
      Object.assign(I18N.es, {
        'r.sacrifice': '{c} se sacrifica.',
                'r.sacMay': 'Sacrificio opcional',
        'r.sacMaySub': '{c}: {n} permanente(s) para sacrificar.',
        'r.sacSkip': 'No sacrificar',
        'r.sacDecline': 'No se sacrifica nada para {c}.',
'r.sacPick': 'Sacrificar',
        'r.sacPickSub': 'Elige qué sacrificar para {c}.',
        'r.sacNo': 'No hay nada que sacrificar para {c}.',
        'r.unlessHd': 'Daño o sacrificio',
        'r.unlessSub': '{c}: {n} de daño salvo que sacrifiques una criatura.',
        'r.unlessTake': 'Recibir {n} de daño',
        'r.unlessGive': 'Sacrificar',
        'r.unlessSac': '{c}: {t} se sacrifica y el daño no llega.',
        'r.unlessHit': '{c}: {n} de daño, sin sacrificio.',
        'r.sacUnless': '{c}: se sacrifica {t}.',
        'r.scryHd': 'Scry {n}',
        'r.scrySub': 'Elige qué queda arriba, en orden.',
        'r.surveilHd': 'Vigilar {n}',
        'r.surveilSub': 'Lo que no quede arriba va al cementerio.',
        'r.scryTop': 'Dejar arriba',
        'r.scryBottom': 'Al fondo',
        'r.scryBin': 'Al cementerio',
        'r.scryDone': 'Scry {n}: {k} arriba, {b} al fondo.',
        'r.surveilDone': 'Vigilancia {n}: {k} arriba, {b} al cementerio.',
        'r.prowess': 'Destreza: {c} +1/+1.',
        'r.proAbil': 'Habilidades con sacrificio',
        'r.needMana': 'No hay maná para {c}.',
        'r.needSac': 'Falta una criatura que sacrificar para {c}.',
        'r.cost': 'Coste: {c}',
        'r.counters': '{n} contador(es) +1/+1 a {t}.',
        'r.exile': '{c} exilia {t}.',
        'r.costLess': '{c} cuesta {n} menos.',
        'r.actUse': '{c}: {a}.'
      });
      Object.assign(I18N.en, {
        'r.sacrifice': '{c} is sacrificed.',
                'r.sacMay': 'Optional sacrifice',
        'r.sacMaySub': '{c}: {n} permanent(s) to sacrifice.',
        'r.sacSkip': 'Do not sacrifice',
        'r.sacDecline': 'Nothing is sacrificed for {c}.',
'r.sacPick': 'Sacrifice',
        'r.sacPickSub': 'Choose what to sacrifice for {c}.',
        'r.sacNo': 'Nothing to sacrifice for {c}.',
        'r.unlessHd': 'Damage or sacrifice',
        'r.unlessSub': '{c}: {n} damage unless you sacrifice a creature.',
        'r.unlessTake': 'Take {n} damage',
        'r.unlessGive': 'Sacrifice',
        'r.unlessSac': '{c}: {t} is sacrificed and the damage does not happen.',
        'r.unlessHit': '{c}: {n} damage, no sacrifice.',
        'r.sacUnless': '{c}: {t} is sacrificed.',
        'r.scryHd': 'Scry {n}',
        'r.scrySub': 'Choose what stays on top, in order.',
        'r.surveilHd': 'Surveil {n}',
        'r.surveilSub': 'What does not stay on top goes to the graveyard.',
        'r.scryTop': 'Keep on top',
        'r.scryBottom': 'Put on bottom',
        'r.scryBin': 'Put in graveyard',
        'r.scryDone': 'Scry {n}: {k} on top, {b} on bottom.',
        'r.surveilDone': 'Surveil {n}: {k} on top, {b} binned.',
        'r.prowess': 'Prowess: {c} +1/+1.',
        'r.proAbil': 'Sacrifice abilities',
        'r.needMana': 'Not enough mana for {c}.',
        'r.needSac': 'No creature to sacrifice for {c}.',
        'r.cost': 'Cost: {c}',
        'r.counters': '{n} +1/+1 counter(s) on {t}.',
        'r.exile': '{c} exiles {t}.',
        'r.costLess': '{c} costs {n} less.',
        'r.actUse': '{c}: {a}.'
      });
      Object.assign(I18N.fr, {
        'r.sacrifice': '{c} est sacrifié.',
                'r.sacMay': 'Sacrifice facultatif',
        'r.sacMaySub': '{c} : {n} permanent(s) à sacrifier.',
        'r.sacSkip': 'Ne pas sacrifier',
        'r.sacDecline': 'Rien n’est sacrifié pour {c}.',
'r.sacPick': 'Sacrifier',
        'r.sacPickSub': 'Choisissez quoi sacrifier pour {c}.',
        'r.sacNo': 'Rien à sacrifier pour {c}.',
        'r.unlessHd': 'Dégâts ou sacrifice',
        'r.unlessSub': '{c} : {n} dégâts sauf si vous sacrifiez une créature.',
        'r.unlessTake': 'Subir {n} dégâts',
        'r.unlessGive': 'Sacrifier',
        'r.unlessSac': '{c} : {t} est sacrifié et les dégâts n’ont pas lieu.',
        'r.unlessHit': '{c} : {n} dégâts, sans sacrifice.',
        'r.sacUnless': '{c} : {t} est sacrifié.',
        'r.scryHd': 'Scry {n}',
        'r.scrySub': 'Choisissez ce qui reste au-dessus, dans l’ordre.',
        'r.surveilHd': 'Surveillance {n}',
        'r.surveilSub': 'Ce qui ne reste pas au-dessus va au cimetière.',
        'r.scryTop': 'Garder au-dessus',
        'r.scryBottom': 'Mettre en dessous',
        'r.scryBin': 'Au cimetière',
        'r.scryDone': 'Scry {n} : {k} au-dessus, {b} en dessous.',
        'r.surveilDone': 'Surveillance {n} : {k} au-dessus, {b} au cimetière.',
        'r.prowess': 'Prouesse : {c} +1/+1.',
        'r.proAbil': 'Capacités avec sacrifice',
        'r.needMana': 'Mana insuffisant pour {c}.',
        'r.needSac': 'Aucune créature à sacrifier pour {c}.',
        'r.cost': 'Coût : {c}',
        'r.counters': '{n} marqueur(s) +1/+1 sur {t}.',
        'r.exile': '{c} exile {t}.',
        'r.costLess': '{c} coûte {n} de moins.',
        'r.actUse': '{c} : {a}.'
      });
    }
  } catch (e) {}

  /* ---------- ayudas sobre el motor ---------- */
  const isCrea = x => { try { return typeof isCreature === 'function' ? isCreature(x) : !!(x && x.card && x.card.creature); } catch (e) { return false; } };
  const isLnd = x => { try { return typeof isLand === 'function' ? isLand(x) : !!(x && x.card && x.card.land); } catch (e) { return false; } };
  const kOf = (x, k) => { try { return typeof hasKw === 'function' ? !!hasKw(x, k) : false; } catch (e) { return false; } };
  const pOf = x => { try { return typeof pwOf === 'function' ? pwOf(x) : (x.pow || 0) + (x.a || 0); } catch (e) { return (x.pow || 0) + (x.a || 0); } };
  const tOf = x => { try { return typeof thOf === 'function' ? thOf(x) : (x.tou || 0) + (x.b || 0); } catch (e) { return (x.tou || 0) + (x.b || 0); } };
  const typeOf = x => low(x && x.card && x.card.type);
  const others = P => (P && P !== G.you ? G.you : G.ai);
  /* piloto automatico: el jugador no decide nada, asi que ninguna ventana debe
     quedarse esperando un clic (se pararia el turno). */
  const autoPilot = () => {
    /* `G` y `MP` son `let` de nivel superior: existen como global lexico pero no
       como propiedad de `window`, asi que se comprueban con typeof. */
    try { return !!(typeof G !== 'undefined' && G && G.auto) && !(typeof MP !== 'undefined' && MP && MP.live && MP.role === 'guest'); }
    catch (e) { return false; }
  };


  /* playFromHand ya cobró un «as an additional cost … sacrifice» de este hechizo:
     applySpell no debe volver a cobrarlo. */
  let sacCostPending = false;

  /* ---------- selector flotante propio ---------- */
  /* `art`: imagen de la carta que se está decidiendo (scry/surveil).
     `noClose`: sin aspa, para decisiones que no se pueden abandonar sin
     perder cartas (scry/surveil ya las sacó de la biblioteca). */
  function picker(title, sub, opts, cb, art, noClose) {
    const old = document.getElementById('rulesPick');
    if (old) old.remove();
    const box = document.createElement('div');
    box.id = 'rulesPick';
    /* filtros: solo aparecen si las opciones traen su tipo y su lado */
    const FL = ({
      es: { all: 'Todas', creature: 'Criaturas', artifact: 'Artefactos', enchantment: 'Encantamientos', planeswalker: 'Planeswalkers', land: 'Tierras', other: 'Otras', mine: 'Mías', theirs: 'Suyas' },
      en: { all: 'All', creature: 'Creatures', artifact: 'Artifacts', enchantment: 'Enchantments', planeswalker: 'Planeswalkers', land: 'Lands', other: 'Other', mine: 'Mine', theirs: 'Theirs' },
      fr: { all: 'Toutes', creature: 'Créatures', artifact: 'Artefacts', enchantment: 'Enchantements', planeswalker: 'Planeswalkers', land: 'Terrains', other: 'Autres', mine: 'Les miennes', theirs: 'Les siennes' },
    })[(typeof LANG === 'string' ? LANG : 'es')] || {};
    const hasF = opts.some(o => o && o.tag);
    const keys = [];
    if (hasF) {
      keys.push('all');
      ['creature', 'artifact', 'enchantment', 'planeswalker', 'land', 'other'].forEach(k => { if (opts.some(o => o.tag === k)) keys.push(k); });
      const sides = new Set(opts.map(o => o.side).filter(Boolean));
      if (sides.size > 1) { keys.push('mine', 'theirs'); }
    }
    const flt = keys.length > 1
      ? `<div class="rpk-flt">${keys.map((k, i) => `<button data-f="${k}"${i === 0 ? ' class="on"' : ''}>${esc(FL[k] || k)}</button>`).join('')}</div>`
      : '';
    box.innerHTML = `<div class="rpk"><div class="rpk-hd">${esc(title)}</div>${sub ? `<div class="rpk-sub">${esc(sub)}</div>` : ''}${
      art ? `<div class="rpk-art"><img src="${esc(art)}" alt=""></div>` : ''
    }${flt}<div class="rpk-opts">${
      opts.map((o, i) => `<button data-i="${i}"${o.tag ? ` data-tag="${esc(o.tag)}"` : ''}${o.side ? ` data-side="${esc(o.side)}"` : ''}${o.dis ? ' disabled' : ''}${o.tip ? ` title="${esc(o.tip)}"` : ''}>${o.img ? `<img class="rpk-th" src="${esc(o.img)}" alt="">` : ''}<span>${esc(o.label)}</span></button>`).join('')
    }</div>${noClose ? '' : '<button class="rpk-x" data-close="1" aria-label="×">×</button>'}</div>`;
    document.body.appendChild(box);
    box.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { const i = +b.dataset.i; box.remove(); cb(i); }; });
    const fbt = box.querySelectorAll('[data-f]');
    if (fbt.length) {
      const rows = Array.from(box.querySelectorAll('.rpk-opts [data-i]'));
      fbt.forEach(f => {
        f.onclick = () => {
          const key = f.dataset.f;
          rows.forEach(b => {
            const show = key === 'all' || b.dataset.tag === key || b.dataset.side === key;
            b.style.display = show ? '' : 'none';
          });
          fbt.forEach(x => x.classList.toggle('on', x === f));
        };
      });
    }
    const cl = box.querySelector('[data-close]');
    if (cl) cl.onclick = () => box.remove();
    /* Con «Pilote : SÍ» no se espera: se marca la primera opcion disponible (la
       que elegiria la IA) y se resuelve sola, para que el turno siga. */
    if (autoPilot()) {
      let k = opts.findIndex(o => o && !o.dis);
      if (k < 0) k = 0;
      /* banco de partidas: se elige al instante, sin espera ni parpadeo */
      if (window.__simFast) { box.remove(); try { cb(k); } catch (e) {} return box; }
      const ab = box.querySelector('[data-i="' + k + '"]');
      if (ab) { ab.classList.add('ai'); ab.style.outline = '2px solid #e8cf91'; ab.style.outlineOffset = '2px'; }
      setTimeout(() => { if (box.parentNode) { box.remove(); cb(k); } }, 700);
      return box;
    }
    return box;
  }

  /* ============================================================
     1 · SACRIFICIO
     ============================================================ */
  const valOf = x => {
    if (!x || !x.card) return 0;
    return (x.token ? -100 : 0) + (x.card.cmc || 0) * 0.6 + pOf(x) + tOf(x) - (x.dmg || 0) * 0.3;
  };

  /* saca el permanente del campo como sacrificio (no es «destruir»:
     indestructible no lo salva) y dispara sus «when … dies» */
  function sacrifice(P, perm) {
    if (!perm || !P || (P.bf || []).indexOf(perm) < 0) return false;
    P.bf = P.bf.filter(y => y !== perm);
    P.bf.forEach(y => { if (y.equipTo === perm.id) y.equipTo = null; });
    try { if (typeof G !== 'undefined' && G) G._leftBattlefieldThisTurn = true; } catch (e) {}
    /* El heraldo no va al cementerio: se queda en la zona de mando (CR 903.9).
       La marca `_cmd` la pone `playFromHand` al lanzarlo desde allí. */
    if (!perm.token && !perm._cmd) P.gy.push(perm.name);
    log(T('r.sacrifice', { c: cardNameOf(perm.card) }), who(P));
    if (P.cmd && perm._cmd) {
      G.log.push({ t: T('game.capBack'), c: 'sys' });
    }
    try { if (!G.over && typeof diesTrigger === 'function') diesTrigger(P, perm); } catch (e) {}
    return true;
  }

  function poolFor(P, spec) {
    const bf = (P && P.bf) || [];
    if (spec === 'land') return bf.filter(isLnd);
    if (spec === 'artifact') return bf.filter(x => /artifact/.test(typeOf(x)));
    if (spec === 'enchantment') return bf.filter(x => /enchantment/.test(typeOf(x)));
    if (spec === 'permanent') return bf.slice();
    const cre = bf.filter(isCrea);
    if (spec === 'creature or planeswalker') return bf.filter(x => isCrea(x) || /planeswalker/.test(typeOf(x)));
    return cre;
  }

  /* elige qué sacrificar: tokens primero y luego lo más barato/débil */
  function pickVictim(P, spec) {
    const pool = poolFor(P, spec).slice().sort((a, b) => valOf(a) - valOf(b));
    return pool[0] || null;
  }

  /* «sacrifice a creature» sin objetivo: lo elige quien lo sufre.
     Si hay una criatura peor que el resto se va sola; si el jugador
     humano tiene varias, se le ofrece elegir en un selector. */
  function sacrificeFor(P, spec, srcName, allowChoice, count) {
    const left = Math.max(1, count || 1);
    const pool = poolFor(P, spec);
    if (!pool.length) { log(T('r.sacNo', { c: srcName }), who(P)); return null; }
    const victim = pickVictim(P, spec);
    /* las que sobran tras la primera se eligen solas (el selector es de una en una) */
    const rest = () => {
      for (let i = 1; i < left; i++) {
        if (!poolFor(P, spec).length) return;
        sacrifice(P, pickVictim(P, spec));
      }
    };
    if (allowChoice && P === G.you && !autoPilot() && pool.length > 1) {
      picker(T('r.sacPick'), T('r.sacPickSub', { c: srcName }),
        pool.map(x => ({ label: `${cardNameOf(x.card)} · ${pOf(x)}/${tOf(x)}`, tip: cardNameOf(x.card), img: (typeof cardImg === 'function' ? cardImg(x.card) : '') })),
        i => {
          const target = pool[i] || victim;
          if (target && sacrifice(P, target)) { try { checkDeaths(); renderBoard(); } catch (e) {} }
          rest();
        }, undefined, true);          /* sacrificio forzado: sin «×», no se puede evitar cerrando el selector */
      return victim;
    }
    sacrifice(P, victim);
    rest();
    return victim;
  }

  /* lee la cláusula de sacrificio de un texto y la ejecuta.
     Devuelve el texto sin esa cláusula (para que el motor resuelva el resto). */
  /* una línea de coste lleva «:»; sin dos puntos es un efecto que se resuelve */
  const COST_LINE = /^as an additional cost|^you may sacrifice|rather than pay|^sacrifice (?:this [a-z]+|a|an|another|two|three|\d+)[^:.]{0,40}:/i;

  function handleSacrifice(P, card, srcName, oracle, quiet) {
    const o = low(oracle);
    if (!/sacrific/.test(o)) return oracle;
    const F = P === G.you ? G.ai : G.you;
    let text = oracle;

    /* «sacrifice two creatures» cobra dos; un número que no se entiende, uno */
    const CNT = w => {
      const s = low(w);
      if (/^\d+$/.test(s)) return Math.max(0, +s);
      return ({ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 }[s] || 1);
    };
    const run = (spec, target, allowChoice, count) => {
      const n = Math.max(1, count || 1);
      if (target === 'all') [P, F].forEach(Q => sacrificeFor(Q, spec, srcName, allowChoice, n));
      else if (target === 'foe' || target === 'opponents') sacrificeFor(F, spec, srcName, allowChoice, n);
      else sacrificeFor(P, spec, srcName, allowChoice, n);
    };

    /* «each player sacrifices …» */
    let m = o.match(/each player sacrifices? (a|an|one|two|three|four|\d+) ([a-z ]{3,24})/);
    if (m) {
      run(m[2].replace(/^(creature|permanent)\b.*/, m[2].trim()).split(' ')[0], 'all', !quiet, CNT(m[1]));
      return stripClause(oracle, /each player sacrifices?[^.]*\.?/i);
    }
    /* «each opponent sacrifices» */
    if (/each opponent sacrifices?/.test(o)) {
      const om = o.match(/each opponent sacrifices? (a|an|one|two|three|four|\d+) ([a-z]+)/);
      run(om ? om[2] : 'creature', 'opponents', !quiet, om ? CNT(om[1]) : 1);
      return stripClause(oracle, /each opponent sacrifices?[^.]*\.?/i);
    }
    /* «target player sacrifices an attacking or blocking creature» (Celestial Flare).
       Forge: SacValid$ Creature.attacking,Creature.blocking — si no hay ninguna, no
       se sacrifica nada. */
    if (/sacrifices? (?:an? )?attacking (?:or blocking )?creature/.test(o)) {
      const pool = (F.bf || []).filter(x => x.attacking || x.blocking);
      if (pool.length) {
        const victim = pool.slice().sort((a, b) => valOf(a) - valOf(b))[0];
        sacrifice(F, victim);
      } else log(T('r.sacNo', { c: srcName }), who(P));
      return stripClause(oracle, /sacrifices? (?:an? )?attacking (?:or blocking )?creature[^.]*\.?/i);
    }

    /* «target player sacrifices» / «that player sacrifices» / «its controller sacrifices» */
    if (/(target|that|its controller|defending) (?:player|opponent) sacrifices?/.test(o)) {
      const tm = o.match(/(?:target|that|its controller|defending) (?:player|opponent) sacrifices? (a|an|one|two|three|four|\d+) ([a-z]+)/);
      run(tm ? tm[2] : 'creature', 'foe', !quiet, tm ? CNT(tm[1]) : 1);
      return stripClause(oracle, /(?:target|that|its controller|defending) (?:player|opponent) sacrifices?[^.]*\.?/i);
    }
    /* «sacrifice this creature» / «sacrifice it» (efecto, no coste) */
    if (/sacrifice (this creature|this permanent|this artifact|this enchantment|it)\b/.test(o) && !COST_LINE.test(o)) {
      const found = (P.bf || []).filter(x => x.card && card && low(x.card.name) === low(card.name))[0]
        || (P.bf || []).filter(x => x.card && card && x.card.name === card.name)[0];
      if (found) sacrifice(P, found);
      else log(T('r.sacNo', { c: srcName }), who(P));
      return stripClause(oracle, /sacrifice (this creature|this permanent|this artifact|this enchantment|it)[^.]*\.?/i);
    }
    /* «you may sacrifice …»: es una elección del jugador, no una obligación.
       Se ofrece con el selector (la opción marcada por defecto es NO sacrificar, que
       es lo que decide el piloto y la IA: el motor no sabe cobrar la recompensa del
       «if you do», así que aceptar sería perder la criatura a cambio de nada) y la
       cláusula se quita igual, para que el resto del hechizo siga su curso. */
    /* ojo: COST_LINE empieza por «^you may sacrifice», así que aquí no sirve:
       un coste de verdad lleva «as an additional cost» o dos puntos. */
    const costLike = /^as an additional cost|rather than pay|sacrifice[^:.]{0,40}:/i;
    const mayM = !costLike.test(o) && o.match(/you may sacrifice (?:a|an|another|one|two|three|\d+) ([a-z]+(?: or [a-z]+)?)/);
    if (mayM) {
      const specMay = mayM[1].replace(/\s+or\s+planeswalker/, '').trim();
      const poolMay = poolFor(P, specMay);
      if (poolMay.length) {
        if (P === G.you && !quiet && !autoPilot()) {
          picker(T('r.sacMay'), T('r.sacMaySub', { c: srcName, n: poolMay.length }), [
            { label: T('r.sacSkip') },
            { label: T('r.sacPick') + ' · ' + cardNameOf(pickVictim(P, specMay).card) }
          ], i => {
            if (i === 1) {
              const v = pickVictim(P, specMay);
              if (v && sacrifice(P, v)) { try { checkDeaths(); renderBoard(); } catch (e) {} }
            } else {
              log(T('r.sacDecline', { c: srcName }), who(P));
            }
          });
        } else {
          log(T('r.sacDecline', { c: srcName }), who(P));
        }
      }
      return stripClause(oracle, /you may sacrifice (?:a|an|another|one|two|three|\d+) [a-z ]{3,26}[^.]*\.?/i);
    }
    /* «sacrifice a creature / another creature / a land» como efecto.
       Si es alternativo («unless»), no se fuerza. */
    const optional = /may have you sacrifice|unless (?:.{0,60}sacrific|you (?:pay|discard|exile))/i.test(o);
    m = o.match(/sacrifice (a|an|another|one|two|three|four|\d+) ([a-z]+(?: or [a-z]+)?)/);
    if (m && !optional && !COST_LINE.test(o)) {
      run(m[2].replace(/\s+or\s+planeswalker/, '').trim(), 'self', true, CNT(m[1]));
      return stripClause(oracle, /sacrifice (?:a|an|another|one|two|three|four|\d+) [a-z ]{3,26}[^.]*\.?/i);
    }
    return oracle;
  }

  /* «… deals N damage to <alguien> unless <ese jugador> sacrifices a creature»
     (Demanding Dragon). Antes se cobraba el sacrificio y el daño a la vez; ahora
     quien lo sufre elige: se le ofrece con el selector y la IA decide por valor
     (sacrifica si la criatura cuesta menos que el daño). La frase entera se quita
     del texto para que el motor no vuelva a cobrar el daño. */
  function handleUnless(P, oracle, card, srcName, quiet) {
    const o = low(oracle);
    if (!/unless/.test(o)) return oracle;
    const rx = /deals? (\d+) damage to (target opponent|target player|each opponent|that player|you|any target) unless (?:that player|its controller|you|an opponent|defending player) sacrifices? (?:a|an|one) ([a-z]+)/i;
    const m = rx.exec(o);
    if (!m) return oracle;
    const n = +m[1];
    const sufferer = /^you$/.test(m[2]) ? P : others(P);
    const spec = m[3].replace(/\s+or\s+planeswalker$/, '').trim();
    const line = /deals? \d+ damage to [^.]*?unless [^.]*\.?/i;
    const pool = poolFor(sufferer, spec);
    if (!pool.length) {
      /* sin criatura que sacrificar, no hay elección: se come el daño */
      spreadDamage(P, n, [sufferer], card, srcName);
      log(T('r.unlessHit', { c: srcName, n }), who(sufferer));
      return stripClause(oracle, line);
    }
    const victim = pickVictim(sufferer, spec);
    const give = () => {
      if (sacrifice(sufferer, victim)) {
        log(T('r.unlessSac', { c: srcName, t: cardNameOf(victim.card) }), who(sufferer));
        try { checkDeaths(); renderBoard(); } catch (e) {}
      }
    };
    const take = () => {
      spreadDamage(P, n, [sufferer], card, srcName);
      log(T('r.unlessHit', { c: srcName, n }), who(sufferer));
    };
    if (sufferer === G.you && !quiet && !autoPilot()) {
      picker(T('r.unlessHd'), T('r.unlessSub', { c: srcName, n }),
        [{ label: T('r.unlessTake', { n }) },
         { label: T('r.unlessGive') + ' · ' + cardNameOf(victim.card) }],
        i => { if (i === 0) take(); else give(); },
        (typeof cardImg === 'function' ? cardImg(card) : ''));
    } else if (victim.token || n >= tOf(victim)) {
      give();
    } else {
      take();
    }
    return stripClause(oracle, line);
  }

  function stripClause(text, rx) {
    return String(text || '').replace(rx, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  /* ============================================================
     2 · SCRY / SURVEIL
     ============================================================ */
  function topN(P, n) {
    const out = [];
    for (let i = 0; i < n && (P.lib || []).length; i++) out.push(P.lib.shift());
    return out;
  }

  function autoKeep(P, name, surveil) {
    const c = (typeof cardOfSafe === 'function' ? cardOfSafe(name) : null) || {};
    if (c.land) {
      const lands = ((P.bf || []).filter(isLnd)).length;
      return lands < 5;
    }
    if (surveil) return (c.cmc || 0) <= 6;
    return (c.cmc || 0) <= 4 || Math.random() < 0.5;
  }

  function applyScry(P, kind, n, srcName, quiet, done) {
    n = Math.max(0, Math.min(12, n | 0));
    const cards = topN(P, n);
    if (!cards.length) { if (typeof done === 'function') { try { done(); } catch (e) {} } return 0; }
    const surveil = kind === 'surveil';
    const finish = (keep, rest) => {
      if (keep.length) P.lib.unshift.apply(P.lib, keep);
      if (surveil) P.gy.push.apply(P.gy, rest);
      else P.lib.push.apply(P.lib, rest);
      log(surveil ? T('r.surveilDone', { n: cards.length, k: keep.length, b: rest.length })
                  : T('r.scryDone', { n: cards.length, k: keep.length, b: rest.length }), who(P));
      try { renderBoard(); } catch (e) {}
      /* «siempre que vigiles»: los permanentes que esperan la vigilancia cobran
         aquí (`js/rules_more.js` pone el gancho). */
      if (surveil) { try { if (typeof window.__surveilPayoff === 'function') window.__surveilPayoff(P); } catch (e) {} }
      /* el resto del hechizo («…, then draw two cards») espera a que las cartas
         vuelvan a la biblioteca: si no, se robaría de debajo de las miradas. */
      if (typeof done === 'function') { try { done(); } catch (e) {} }
    };
    if (P === G.you && !quiet && !autoPilot()) {
      const keep = [], rest = [];
      const step = i => {
        if (i >= cards.length) { finish(keep, rest); return; }
        const c = (typeof cardOfSafe === 'function' ? cardOfSafe(cards[i]) : null) || { name: cards[i] };
        const label = cardNameOf(c) + (c.type ? ' · ' + String(c.type).split('—')[0].trim() : '');
        picker(T(surveil ? 'r.surveilHd' : 'r.scryHd', { n: cards.length }), T(surveil ? 'r.surveilSub' : 'r.scrySub') + ' · ' + (i + 1) + '/' + cards.length,
          [{ label: `${T('r.scryTop')} — ${label}` }, { label: `${T(surveil ? 'r.scryBin' : 'r.scryBottom')} — ${label}` }],
          i2 => { (i2 === 0 ? keep : rest).push(cards[i]); step(i + 1); },
          (typeof cardImg === 'function' ? cardImg(c) : ''), true);
      };
      step(0);
      return cards.length;
    }
    const keep = [], rest = [];
    cards.forEach(nm => (autoKeep(P, nm, surveil) ? keep : rest).push(nm));
    finish(keep, rest);
    return cards.length;
  }

  /* ============================================================
     3 · DESTREZA (PROWESS)
     ============================================================ */
  function prowessPump(P) {
    if (!P || !P.bf) return 0;
    let n = 0;
    P.bf.forEach(x => {
      if (!isCrea(x) || !kOf(x, 'prowess')) return;
      x.a = (x.a || 0) + 1; x.b = (x.b || 0) + 1;
      x._prow = (x._prow || 0) + 1; n++;
      log(T('r.prowess', { c: cardNameOf(x.card) }), who(P));
    });
    return n;
  }
  function prowessClear(P) {
    if (!P || !P.bf) return;
    P.bf.forEach(x => {
      if (!x._prow) return;
      x.a -= x._prow; x.b -= x._prow; x._prow = 0;
    });
  }

  /* ============================================================
     4 · «enters tapped» y protección
     ============================================================ */
  const ENTERS_TAPPED = /enters (?:the battlefield )?tapped(?! unless)/i;

  /* ============================================================
     ENVOLTORIOS DEL MOTOR
     ============================================================ */
  if (typeof bestTargets === 'function') {
    const manualTargetBase = bestTargets;
    bestTargets = function (P, role) {
      const list = manualTargetBase.call(this, P, role) || [];
      if(role!=='foe')return list;
      /* el objetivo elegido a mano también pasa por protección y guardia: antes
         esta rama devolvía sin mirarlas, así que la guardia no hacía nada al
         apuntar a mano (ni el jugador ni la IA pagaban nunca). */
      let pool=list;
      if(G._manualTarget)pool=[G._manualTarget,...list.filter(x=>x!==G._manualTarget)];
      {
        return pool.filter(target=>{
          if(!target||!target.card)return true;
          const o=low(enText(target.card));
          /* DEBT · T: no puede ser objetivo de lo que la protege. Acepta varias
             cualidades («from black and from red») y colores/tipos reales; antes
             esto llamaba a .toLower() —que no existe en JS— y lanzaba TypeError. */
          if(protectedFrom(target,(G._src&&G._src.card)||G._srcCard)){
            try{log(T('r.protTag',{c:cardNameOf((G._src&&G._src.card)||G._srcCard)||'?',t:cardNameOf(target.card)}),'you')}catch(e){}
            return false;
          }
          /* «hexproof from black» (Knight of Grace, Veil of Summer): veta solo
             el color nombrado; el resto de hechizos le apuntan con normalidad. */
          const hx=o.match(/hexproof from (white|blue|black|red|green)/g);
          if(hx){
            const src=(G._src&&G._src.card)||G._srcCard;
            const ci=src?((src.ci||[]).map(x=>String(x).toUpperCase())):[];
            const COLS={white:'W',blue:'U',black:'B',red:'R',green:'G'};
            let veto=false;
            hx.forEach(x=>{const c=COLS[x.replace('hexproof from ','').trim()];if(c&&ci.indexOf(c)>=0)veto=true});
            if(veto){
              try{log(T('r.protTag',{c:cardNameOf(src)||'?',t:cardNameOf(target.card)}),'you')}catch(e){}
              return false;
            }
          }
          const ward=o.match(/ward[—:\u2014 -]+(?:pay )?((?:\{[^}]+\})+|\d+ life)/i);
          if(!ward)return true;
          {
            /* paga quien lanza: sirve igual para el jugador y para la IA */
            /* una sola vez por hechizo: el motor pide objetivos más de una vez
               y, sin sello, el lanzador pagaba dos veces. */
            if(target._wardAt && Date.now()-target._wardAt<60)return target._wardOk!==false;   /* repite el veredicto de la primera consulta */
            target._wardAt=Date.now();target._wardOk=true;
            const cost=ward[1];
            if(/\blife\b/i.test(cost)){
              const n=parseInt(cost,10)||0;
              if(!P||P.life<=n){target._wardOk=false;log('Ward: payment unavailable.', P?who(P):'you');return false}
              P.life-=n;
              log('Ward: '+n+' life paid.', who(P));
              try{checkLife()}catch(e){}
            }else{
              const c=costOf({mana:cost});
              if(!P||!canPay(P,c,0)){target._wardOk=false;log('Ward: payment unavailable.', P?who(P):'you');return false}
              payMana(P,c,0);
            }
          }
          return true;
        });
      }
      return list;
    };
  }
  const aplBase = applySpell;
  applySpell = function rulesApplySpell(P, card, srcName, quiet) {
    if (!P || !card) return aplBase.apply(this, arguments);
    /* Se prefiere `oracle`: las capas y los modos pasan ahí el texto que toca
       resolver, y `en` sigue siendo el de la carta entera. Con `en` primero, un
       modo elegido volvía a leerse como «Choose two — • …» y se elegían modos
       sin fin (Lorehold Command en el banco de partidas). */
    let oracle = String(card.oracle || card.en || card.oracle_en || '');
    if (!oracle) return aplBase.apply(this, arguments);
    /* Cartas con rama propia en el motor base: se saltan todos los manejadores
       para que el oráculo llegue íntegro a applySpell base. */
    const _guarded = /family reunion|tear asunder|secrets of the key/i.test(String((card && card.name) || srcName || ''));
    if (_guarded) return aplBase.apply(this, arguments);
    let changed=false;
    /* selector de UN objetivo, con la misma regla para jugador, IA y capas */
    function askTargetNow(P, oracle, card, srcName) {
      if (!(P === G.you && !quiet && !autoPilot() && !G._manualTarget && /\btarget\b/.test(low(oracle)))) return false;
      /* solo las cartas que el texto permite apuntar (CR 115.1); si pide un
         jugador o un hechizo, esta capa no pregunta nada */
      const spec = typeof targetSpecOf === 'function' ? targetSpecOf(oracle) : null;
      let pool = null;
      if (spec && spec.kinds.length) pool = typeof targetsForSpec === 'function' ? targetsForSpec(P, spec) : [];
      else if (!spec) pool = (others(P).bf || []).filter(x => isCrea(x) || /artifact|enchantment|land|planeswalker|permanent/.test(typeOf(x)));
      if (!pool || pool.length <= 1) return false;
      const pickTitle=(typeof LANG==='string'&&LANG==='fr')?'Choisir une cible':((typeof LANG==='string'&&LANG==='en')?'Choose a target':'Elegir objetivo');
      const tagOf = x => {
        if (isCrea(x)) return 'creature';
        const ty = typeOf(x);
        if (/artifact/.test(ty)) return 'artifact';
        if (/enchantment/.test(ty)) return 'enchantment';
        if (/planeswalker/.test(ty)) return 'planeswalker';
        if (/land/.test(ty)) return 'land';
        return 'other';
      };
      picker(pickTitle, T('r.sacPickSub', { c: srcName || cardNameOf(card) }),
        pool.map(x => ({ label: isCrea(x) ? `${cardNameOf(x.card)} · ${pOf(x)}/${tOf(x)}` : `${cardNameOf(x.card)} · ${String(typeOf(x)).split('—')[0].trim()}`,
          tip:cardNameOf(x.card), img:(typeof cardImg==='function'?cardImg(x.card):''),
          tag: tagOf(x), side: (P.bf || []).indexOf(x) >= 0 ? 'mine' : 'theirs' })),
        i => {
          G._manualTarget = pool[i] || pool[0] || null;
          /* se vuelve a entrar en esta capa (no en el motor) para que los
             manejadores de pelea/cementerio usen el objetivo elegido */
          try { rulesApplySpell.call(this, P, Object.assign({}, card, { oracle }), srcName, true); }
          catch(e){}
          finally { G._manualTarget=null; try{checkDeaths();renderBoard()}catch(e){} }
        });
      return true;
    }
    /* último hechizo resuelto, para «copy target spell» (no cuenta la propia copia) */
    try {
      if (!quiet && !card.creature && !card.land && !/copy target [^.]*spell/i.test(low(oracle))) {
        G._lastSpell = { card: card, by: P };
      }
    } catch (e) {}
    /* vida: variantes que el motor antiguo no resolvía. */
    const lowOracle=low(oracle);
    if (/you lose (\d+|one|two|three|four|five) life/i.test(lowOracle)) {
      const m=lowOracle.match(/you lose (\d+|one|two|three|four|five) life/i);
      const words={one:1,two:2,three:3,four:4,five:5};const n=/^\d+$/.test(m[1])?+m[1]:words[m[1]]||1;
      P.life-=n;oracle=stripClause(oracle,/you lose (?:\d+|one|two|three|four|five) life[^.]*\.?/i);changed=true;
      try{log(T('game.lifeLost',{p:P.name,n}),who(P));checkLife()}catch(e){}
      if(!oracle.trim())return true;
    }
    if (/each player loses (\d+|one|two|three|four|five) life/i.test(lowOracle)) {
      const m=lowOracle.match(/each player loses (\d+|one|two|three|four|five) life/i);
      const words={one:1,two:2,three:3,four:4,five:5};const n=/^\d+$/.test(m[1])?+m[1]:words[m[1]]||1;
      [G.you,G.ai].filter(Boolean).forEach(Q=>Q.life-=n);
      oracle=stripClause(oracle,/each player loses (?:\d+|one|two|three|four|five) life[^.]*\.?/i);changed=true;
      try{checkLife()}catch(e){}
      if(!oracle.trim())return true;
    }
    if (/target opponent loses (\d+|one|two|three|four|five) life/i.test(lowOracle)) {
      const m=lowOracle.match(/target opponent loses (\d+|one|two|three|four|five) life/i);
      const words={one:1,two:2,three:3,four:4,five:5};const n=/^\d+$/.test(m[1])?+m[1]:words[m[1]]||1;
      const foe=others(P);foe.life-=n;
      oracle=stripClause(oracle,/target opponent loses (?:\d+|one|two|three|four|five) life[^.]*\.?/i);changed=true;
      try{checkLife()}catch(e){}
      if(!oracle.trim())return true;
    }
    if (/target player gains (\d+|one|two|three|four|five) life/i.test(lowOracle)) {
      const m=lowOracle.match(/target player gains (\d+|one|two|three|four|five) life/i);
      const words={one:1,two:2,three:3,four:4,five:5};const n=/^\d+$/.test(m[1])?+m[1]:words[m[1]]||1;
      P.life+=n;
      oracle=stripClause(oracle,/target player gains (?:\d+|one|two|three|four|five) life[^.]*\.?/i);changed=true;
      if(!oracle.trim())return true;
    }
    /* prevención de daño de verdad (antes solo se marcaba una bandera muerta) */
    if (/prevent (?:all )?(?:the next )?\d* ?(?:combat )?damage/i.test(lowOracle)) {
      if (applyPrevention(oracle, P, card)) {
        oracle = stripClause(oracle, /prevent (?:all |the next )?[^.]*damage[^.]*\.?/i);
        changed = true;
        if (!oracle.trim()) return true;
      }
    }
    /* modos («Choose one — • …», Forge: CharmEffect) */
    {
      const md = modesOf(oracle);
      if (md) {
        const chosen = [];
        const run = () => {
          chosen.forEach(ix => {
            try { rulesApplySpell.call(this, P, Object.assign({}, card, { oracle: md.modes[ix], en: md.modes[ix] }), srcName, quiet); } catch (e) {}
          });
          if (md.before.trim()) {
            try { aplBase.call(this, P, Object.assign({}, card, { oracle: md.before.trim(), en: md.before.trim() }), srcName, quiet); } catch (e) {}
          }
          try { checkDeaths(); renderBoard(); } catch (e) {}
        };
        if (autoPilot() || quiet || P !== G.you || md.n > 1) {
          for (let i = 0; i < md.n; i++) chosen.push(i);
          run();
          return true;
        }
        picker(T('r.modeHd'), T('r.modeSub', { c: srcName || cardNameOf(card) }),
          md.modes.map(txt => ({ label: txt, tip: txt })),
          i => { chosen.push(i); run(); });
        return true;
      }
    }
    /* CR 601.2c: el objetivo se elige al lanzar, antes del efecto. Antes esta
       pregunta estaba después del daño y de «unless», así que un removal o un
       pump de un solo objetivo caía sobre la mejor criatura sin que el jugador
       eligiera nada. */
    if (askTargetNow.call(this, P, oracle, card, srcName)) return true;
    /* «… unless <jugador> sacrifices a creature»: elección antes que el daño */
    {
      const afterUnless = handleUnless(P, oracle, card, srcName || cardNameOf(card), !!quiet);
      if (afterUnless !== oracle) { oracle = afterUnless; changed = true; if (!oracle.trim()) return true; }
    }
    /* daño con protección y prevención (Forge: DamageDealEffect + ReplaceDamage) */
    {
      const afterDmg = handleSpellDamage(P, oracle, card, srcName || cardNameOf(card));
      if (afterDmg !== oracle) {
        oracle = afterDmg; changed = true;
        if (!oracle.trim()) return true;
      }
    }
    /* copias (Forge: CopySpellAbilityEffect / CopyPermanentEffect) */
    {
      const afterCopy = handleCopy.call(this, P, oracle, card, srcName || cardNameOf(card), !!quiet, rulesApplySpell);
      if (afterCopy !== oracle) {
        oracle = afterCopy; changed = true;
        if (!oracle.trim()) return true;
      }
    }
    if (/counter target [^.]*\bspell\b/i.test(lowOracle)) {
      P._counterReady = true;
      oracle=stripClause(oracle,/counter target [^.]*\bspell\b[^.]*\.?/i);changed=true;
      log('Contrarresta preparada: '+(srcName||cardNameOf(card)),who(P));
      if(!oracle.trim())return true;
    }
    try {
      /* «As an additional cost to cast this spell, sacrifice a creature»
         (Blood for Bones): en juego normal lo cobra playFromHand, así que
         aquí solo se cobra cuando el hechizo llega por otra vía. */
      if (!sacCostPending && /as an additional cost to cast [^.]{0,80}sacrific/i.test(oracle)) {
        const addSac = oracle.match(/as an additional cost to cast [^.]{0,80}?sacrifice (?:a|an|another|one) ([a-z]+)/i);
        if (addSac) sacrificeFor(P, low(addSac[1]), srcName || cardNameOf(card), !quiet && P === G.you);
        oracle = stripClause(oracle, /as an additional cost to cast [^.]*\.?/i);
        changed = true;
        if (!oracle.trim()) return true;
      }
      if (/sacrific/i.test(oracle)) {
        const rest = handleSacrifice(P, card, srcName || cardNameOf(card), oracle, !!quiet);
        if (rest !== oracle) { oracle = rest; changed = true; }
        if (!oracle.trim()) return true;
      }
      const after = handleCounters(P, oracle, srcName || cardNameOf(card));
      if (after !== oracle) { oracle = after; changed = true; }
      const afterEx = handleExile(P, oracle, srcName || cardNameOf(card));
      if (afterEx !== oracle) { oracle = afterEx; changed = true; }
      const afterMill = handleMill(P, oracle, srcName || cardNameOf(card));
      if (afterMill !== oracle) { oracle = afterMill; changed = true; }
      const afterPhase = handlePhase(P, oracle, srcName || cardNameOf(card));
      if (afterPhase !== oracle) { oracle = afterPhase; changed = true; }
      if (!oracle.trim()) return true;
      const afterDisc = handleDiscardMore(P, oracle, srcName || cardNameOf(card));
      if (afterDisc !== oracle) { oracle = afterDisc; changed = true; }
      if (!oracle.trim()) return true;
      const afterExG = handleExileCardFromGrave(P, oracle, srcName || cardNameOf(card));
      if (afterExG !== oracle) { oracle = afterExG; changed = true; }
      if (!oracle.trim()) return true;
      const afterFight = handleFight(P, oracle, srcName || cardNameOf(card));
      if (afterFight !== oracle) { oracle = afterFight; changed = true; }
      const afterRe = handleReanimate(P, oracle, srcName || cardNameOf(card));
      if (afterRe !== oracle) { oracle = afterRe; changed = true; }
      const afterPump = singlePump(P, oracle, srcName || cardNameOf(card));
      if (afterPump !== oracle) { oracle = afterPump; changed = true; }
      const afterTeam = teamPump(P, oracle, srcName || cardNameOf(card));
      if (afterTeam !== oracle) { oracle = afterTeam; changed = true; }
      if (!oracle.trim()) return true;
      const m = oracle.match(/\b(scry|surveil)\s+(\d+)\b/i);
      if (m) {
        /* El texto entre paréntesis es recordatorio: el motor antiguo tiene su
           propia rama de scry y, al leer «To scry 2, …», hacía un segundo scry
           que mandaba al fondo la carta de debajo. */
        oracle = stripClause(oracle, /\b(scry|surveil)\s+\d+\b\.?/i)
          .replace(/\([^)]*\)/g, ' ').replace(/\s{2,}/g, ' ').trim();
        changed = true;
        const src = srcName || cardNameOf(card);
        /* «Scry N, then draw …»: primero el scry, después el robo (regla real). */
        if (/^(?:,?\s*then\s*)?draw\s+(?:a|one|two|three|four|five|\d+)\s+cards?\.?$/i.test(oracle)) {
          const rest = oracle;
          applyScry(P, low(m[1]), +m[2], src, !!quiet, () => {
            try { aplBase.call(this, P, Object.assign({}, card, { oracle: rest }), srcName, quiet); }
            catch (e) {}
            finally { try { checkDeaths(); renderBoard(); } catch (e) {} }
          });
          return true;
        }
        applyScry(P, low(m[1]), +m[2], src, !!quiet);
        if (!oracle.trim()) return true;
      }
    } catch (e) { changed = false; }

    /* destreza: si la capa de sets (cm-ux-v2) ya la aplica al lanzar, no se
       repite aquí; solo se usa en los tableros que no la tienen. */
    try {
      const hasCast = !!(window.__setRules && typeof window.__setRules.castTriggers === 'function');
      if (!hasCast && !quiet && !card.creature && !card.land && card.mana !== undefined && card.mana !== '') prowessPump(P);
    } catch (e) {}

    /* el 5.º argumento es el permanente que dispara la habilidad: si no se
       reenvía, «this creature» se pierde y el efecto cae en otra criatura. */
    return aplBase.call(this, P, changed ? Object.assign({}, card, { oracle: oracle }) : card, srcName, quiet, arguments[4]);
  };

  /* «enters tapped» al crear cualquier permanente */
  const instBase = (typeof instantiate === 'function') ? instantiate : null;
  if (instBase) {
    instantiate = function (name, token, deck) {
      const perm = instBase.apply(this, arguments);
      try {
        if (perm && perm.card && !token && ENTERS_TAPPED.test(String(enText(perm.card) || ''))) perm.tapped = true;
      } catch (e) {}
      return perm;
    };
  }

  /* fin de turno: se cae la destreza */
  if (typeof untapAll === 'function') {
    const untapBase = untapAll;
    untapAll = function (P) {
      try { prowessClear(P); } catch (e) {}
      return untapBase.apply(this, arguments);
    };
  }

  /* ============================================================
     5 · HABILIDADES ACTIVADAS CON SACRIFICIO
     ============================================================ */
  function sacAbilities(card) {
    const out = [];
    String((card && enText(card)) || '').split('\n').forEach(line => {
      const s = line.trim();
      if (!s || /^\[/.test(s)) return;
      const m = s.match(/^([^:]{1,130}):\s*(.+)$/);
      if (!m) return;
      const cost = m[1].trim(), eff = m[2].trim();
      if (!/sacrifice/i.test(cost)) return;
      if (/^(when|whenever|at |if |enchant|equip|ward|flash)/i.test(cost)) return;
      if (/^as an additional cost|rather than pay/i.test(cost)) return;
      const syms = cost.match(/\{[^}]+\}/g) || [];
      const mana = syms.filter(x => !/^\{[TQXS]\}$/i.test(x)).join('');
      const nm = String((card && card.name) || '').trim();
      const selfName = nm
        ? new RegExp('sacrifice\\s+' + nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(cost)
        : false;
      const selfSac = /sacrifice (this|it)\b/i.test(cost) || selfName;
      const other = cost.match(/sacrifice (a|an|another|one|two|three|\d+) ([a-z]+)/i);
      out.push({
        cost, eff, mana, tap: /\{T\}/i.test(cost),
        life: +((cost.match(/pay (\d+) life/i) || [])[1] || 0),
        discard: /discard a card/i.test(cost),
        sac: selfSac ? 'self' : (other ? 'other' : 'none'),
        sacWhat: other ? low(other[2]) : ''
      });
    });
    return out.slice(0, 5);
  }

  /* habilidades activadas con coste de maná, giro o vidas (sin sacrificio:
     esas las lee sacAbilities y las de descarte/exilio la capa adv-rules-2) */
  function generalAbilities(card) {
    const out = [];
    String((card && enText(card)) || '').split('\n').forEach(line => {
      const s = line.trim();
      if (!s || /^\[/.test(s)) return;
      const m = s.match(/^([^:]{1,120}):\s*(.+)$/);
      if (!m) return;
      const cost = m[1].trim(), eff = m[2].trim();
      if (/^(when|whenever|at |if |enchant|equip|ward|flash|cycling|kicker|buyback|madness|foretell|disturb|chapter|level up|cumulative upkeep|echo|unearth|bestow|suspend|vanishing|fading|crew|saddle|reconfigure|prototype|casualty|bargain|gift|offspring|impending)/i.test(cost)) return;
      if (/sacrifice|discard|exile .*from your graveyard|return .*from your graveyard/i.test(cost)) return;
      const OILW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
      const om = cost.match(/remove (a|an|one|two|three|four|five|\d+) oil counters?/i);
      const oilCost = om ? (OILW[low(om[1])] || (+om[1] || 0)) : 0;
      if (!/\{|pay \d+ life/i.test(cost) && !oilCost) return;
      if (/\badd \{/i.test(eff)) return;                       /* fuentes de maná: las usa el motor */
      if (!/draw|gain \d+ life|lose \d+ life|damage|destroy|exile|tap |untap|gets [+-]|gains? (?:indestructible|flying|trample|deathtouch|vigilance|lifelink|hexproof|first strike|double strike|menace|reach|haste)|gain lifelink|gains lifelink|counter|token|mill|scry|surveil|discard|put .*onto the battlefield|return .*hand|return .*from your graveyard|adapt \d|monstrosity/i.test(eff)) return;
      const syms = cost.match(/\{[^}]+\}/g) || [];
      const energy = syms.filter(x => /^\{E\}$/i.test(x)).length;
      const mana = syms.filter(x => !/^\{[TQXS]\}$/i.test(x) && !/^\{E\}$/i.test(x)).join('');
      out.push({
        cost, eff, mana, tap: /\{T\}/i.test(cost), energy, oil: oilCost,
        life: +((cost.match(/pay (\d+) life/i) || [])[1] || 0), sac: 'none',
        gy: /from your graveyard to/i.test(eff)
      });
    });
    return out.slice(0, 5);
  }
  const allAbilities = card => sacAbilities(card).concat(generalAbilities(card));

  /* cartas del cementerio a las que puede apuntar una habilidad de retorno
     (Gravewaker: «target creature card from your graveyard») */
  function gyTargets(P, eff) {
    const m = /from your graveyard to/i.test(String(eff || ''))
      ? /(?:return )?(?:target |up to \w+ target )?(\w+) cards? from your graveyard/i.exec(String(eff || ''))
      : null;
    const type = m ? low(m[1]) : '';
    return (((P && P.gy) || [])).filter(nm => {
      if (!type || type === 'card') return true;
      let c = null;
      try { c = cardOfSafe(nm); } catch (e) {}
      if (!c) return false;
      return type === 'permanent' || String(c.type || '').toLowerCase().indexOf(type) >= 0;
    });
  }

  function canUse(P, perm, a) {
    if (!P || !perm || !a) return false;
    if (!a.tap && !a.mana && !a.life && !a.energy && !a.oil && !a.discard && perm._rulesTurn === G.turnNo) return false;
    if (a.tap && (perm.tapped || (isCrea(perm) && perm.summoning))) return false;
    if (a.life && P.life <= a.life) return false;
    /* {E}: energía (CR 107.14) */
    if (a.energy && (P.energy || 0) < a.energy) return false;
    if (a.oil && (perm.oil || 0) < a.oil) return false;
    if (a.discard && !((P.hand || []).length)) return false;
    if (a.gy && !gyTargets(P, a.eff).length) return false;
    if (a.mana && typeof canPay === 'function' && !canPay(P, costOf({ mana: a.mana }), 0)) return false;
    if (a.sac === 'other' && poolFor(P, a.sacWhat || 'creature').filter(x => x !== perm).length === 0) return false;
    return true;
  }

  function finishUse(P, perm, a, victim) {
    let eff = a.eff;
    /* Ayli: «You gain life equal to the sacrificed creature's toughness» */
    if (victim && /gain life equal to (?:the sacrificed creature's|that creature's|its) toughness/i.test(eff)) {
      const n = Math.max(0, typeof thOf === 'function' ? thOf(victim) : (victim.tou || 0));
      eff = 'You gain ' + n + ' life.';
    }
    /* Vito: «Creatures you control gain lifelink until end of turn» */
    if (/creatures you control gain lifelink until end of turn/i.test(eff) && P && P.bf) {
      P.bf.filter(isCrea).forEach(x => { x._kwLifelinkTurn = G.turnNo; });
      try { renderBoard(); } catch (e) {}
      return true;
    }
    /* Adapt N (Benthic Biomancer): solo pone contadores si no tenía ninguno */
    const adapt = eff.match(/^adapt (\d+)/i);
    if (adapt) {
      const n = +adapt[1];
    /* CR 702.151a: adaptar solo mira los contadores +1/+1, no un pump del turno */
      if ((perm.ctr || 0) === 0) {
        /* los contadores van aquí (no por applySpell): hay que disparar a mano
           «whenever one or more +1/+1 counters are put on ~» */
        const snap = new Map();
        try { [].concat(G.you.bf || [], G.ai.bf || []).forEach(x => snap.set(x.id, (x.ctr || 0) + (x.mctr || 0))); } catch (e) {}
        perm.a = (perm.a || 0) + n;
        perm.b = (perm.b || 0) + n;
        log(T('r.counters', { n, t: cardNameOf(perm.card) }), who(P));
        try { runCounterTriggers(snap); } catch (e) {}
      }
      try { renderBoard(); } catch (e) {}
      return true;
    }
    try { applySpell(P, Object.assign({}, perm.card, { oracle: eff }), cardNameOf(perm.card), true); } catch (e) {}
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return true;
  }

  /* Aryel: «Tap X untapped Knights: destroy target creature with power X or less» */
  const isKnight = x => /knight/i.test(String(x.card.type || '')) ||
    [].concat(G.you.bf, G.ai.bf).some(d => d.attachTo === x.id && /is a knight/i.test(String(d.card.oracle || '')));
  function knightDestroy(P, perm, a) {
    const foe = P === G.you ? G.ai : G.you;
    const knights = P.bf.filter(x => x !== perm && !x.tapped && isCrea(x) && isKnight(x));
    const pool = foe.bf.filter(x => isCrea(x) && pOf(x) <= knights.length && !(typeof hasKw === 'function' && (hasKw(x, 'hexproof') || hasKw(x, 'indestructible'))));
    if (!pool.length || perm.tapped || perm.summoning || (a.mana && !canPay(P, costOf({ mana: a.mana }), 0))) {
      if (P === G.you && typeof toast === 'function') toast('Aryel: no hay objetivo, maná o caballeros suficientes.');
      return false;
    }
    const go = victim => {
      if (!victim || perm.tapped || (a.mana && !payMana(P, costOf({ mana: a.mana }), 0))) return;
      perm.tapped = true;
      knights.slice(0, Math.max(0, pOf(victim))).forEach(k => { k.tapped = true; });
      foe.bf = foe.bf.filter(x => x !== victim);
      if (!victim.token && !victim._cmd) foe.gy.push(victim.name);
      log(cardNameOf(perm.card) + ': ' + cardNameOf(victim.card) + ' ✖', who(P));
      try { checkDeaths(); renderBoard(); } catch (e) {}
    };
    if (P === G.you && !autoPilot()) {
      picker(cardNameOf(perm.card), a.cost, pool.map(x => ({ label: cardNameOf(x.card) + ' · ' + pOf(x) + '/' + tOf(x), tip: cardNameOf(x.card), img: typeof cardImg === 'function' ? cardImg(x.card) : '' })), i => go(pool[i]));
    } else go(pool.sort((x, y) => valOf(y) - valOf(x))[0]);
    return true;
  }

  function use(P, perm, a) {
    if (/tap x untapped knights/i.test(a.cost)) return knightDestroy(P, perm, a);
    if (!canUse(P, perm, a)) {
      if (P === G.you && typeof toast === 'function') toast(T('r.needMana', { c: cardNameOf(perm.card) }));
      return false;
    }
    const wasTapped = perm.tapped;
    if (a.mana && typeof payMana === 'function' && !payMana(P, costOf({ mana: a.mana }), 0)) {
      if (P === G.you && typeof toast === 'function') toast(T('r.needMana', { c: cardNameOf(perm.card) }));
      return false;
    }
    if (a.tap) perm.tapped = true;
    if (a.life) P.life -= a.life;
    if (a.energy) P.energy = (P.energy || 0) - a.energy;
    if (a.oil) perm.oil = (perm.oil || 0) - a.oil;
    if (a.discard) { try { if (typeof discardOne === 'function') discardOne(P); } catch (e) {} }
    perm._rulesTurn = G.turnNo;
    log(T('r.actUse', { c: cardNameOf(perm.card), a: a.cost }), who(P));
    let victim = null;
    if (a.sac === 'self') {
      sacrifice(P, perm);
    } else if (a.sac === 'other') {
      const pool = poolFor(P, a.sacWhat || 'creature').filter(x => x !== perm);
      if (P === G.you && !autoPilot() && pool.length > 1) {
        const costName = cardNameOf(perm.card);
        picker(T('r.sacPick'), T('r.sacPickSub', { c: costName }),
          pool.map(x => ({
            label:`${cardNameOf(x.card)} · ${pOf(x)}/${tOf(x)}`,
            tip:cardNameOf(x.card),
            img:(typeof cardImg==='function'?cardImg(x.card):'')
          })),
          i => {
            victim = pool[i] || null;
            if (victim) sacrifice(P, victim);
            try { finishUse(P, perm, a, victim); } catch(e){}
          });
        return true;
      }
      victim = pool.sort((x, y) => valOf(x) - valOf(y))[0] || null;
      if (victim) sacrifice(P, victim);
    }
    if (!a.sac || a.sac === 'none') perm.tapped = a.tap ? true : wasTapped;
    return finishUse(P, perm, a, victim);
  }

  /* insignia en las cartas propias que tienen habilidades de sacrificio */
  function paintBadges() {
    if (!G || !G.you) return;
    const inGame = document.body.classList.contains('arena-mat-on') || document.getElementById('jYouBf');
    if (!inGame) return;
    document.querySelectorAll('#jYouBf .bcard[data-perm]').forEach(el => {
      const perm = (G.you.bf || []).find(x => x.id === +el.dataset.perm);
      const has = perm && allAbilities(perm.card).some(a => canUse(G.you, perm, a));
      const badge = el.querySelector('.rules-act');
      if (!has) { if (badge) badge.remove(); return; }
      if (badge) return;
      const b = document.createElement('button');
      b.className = 'rules-act';
      b.type = 'button';
      b.textContent = '◈';
      b.title = T('r.proAbil');
      b.onclick = ev => {
        ev.preventDefault(); ev.stopPropagation();
        const abs = allAbilities(perm.card);
        picker(T('r.proAbil') + ' · ' + cardNameOf(perm.card), T('r.cost', { c: abs.map(a => a.cost).join(' / ') }),
          abs.map(a => ({ label: `${a.cost} — ${a.eff}`, dis: !canUse(G.you, perm, a), tip: a.eff })),
          i => use(G.you, perm, abs[i]));
      };
      el.appendChild(b);
    });
  }

  const rbBase = (typeof renderBoard === 'function') ? renderBoard : null;
  if (rbBase) {
    renderBoard = function () {
      const r = rbBase.apply(this, arguments);
      try { paintBadges(); } catch (e) {}
      return r;
    };
  }


  /* ============================================================
     6 · COMBATE: no se puede bloquear
     ============================================================ */
  const kwOf = x => (((x && x.card && x.card.kw) || []).map(k => low(k)));
  const colsOf = x => ((x && x.card && x.card.colors) || []).map(c => String(c).toUpperCase());

  function unblockable(x) {
    if (!x || !x.card) return false;
    const o = low(enText(x.card));
    if (kwOf(x).includes('unblockable')) return true;
    return /can'?t be blocked|cannot be blocked|can not be blocked|\bunblockable\b/.test(o);
  }
  function evasionOf(x) {
    const o = low((x && x.card && enText(x.card)) || '');
    if (/\bfear\b/.test(o)) return 'fear';
    if (/\bintimidate\b/.test(o)) return 'intimidate';
    return '';
  }
  /* Caminar por X (landwalk): la criatura no se puede bloquear si el jugador que
     defiende controla una tierra de ese tipo. El defensor se deduce del bloqueador:
     el bloqueador siempre está en el campo de quien defiende. */
  const LANDWALK = ['plains', 'island', 'swamp', 'mountain', 'forest'];
  function landwalkOf(x) {
    const o = low(((x && x.card && enText(x.card)) || '') + ' ' + kwOf(x).join(' '));
    for (let i = 0; i < LANDWALK.length; i++) {
      if (new RegExp('\\b' + LANDWALK[i] + 'walk\\b').test(o)) return LANDWALK[i];
    }
    if (/\bdesertwalk\b/.test(o)) return 'desert';
    return '';
  }
  function defenderOf(b) {
    try {
      if (typeof G === 'undefined' || !G) return null;
      if (G.you && (G.you.bf || []).indexOf(b) >= 0) return G.you;
      if (G.ai && (G.ai.bf || []).indexOf(b) >= 0) return G.ai;
    } catch (e) {}
    return null;
  }
  function landwalkBlocked(a, b) {
    const t = landwalkOf(a);
    if (!t) return false;
    const def = defenderOf(b);
    if (!def) return false;
    return (def.bf || []).some(function (l) {
      const ty = low((l && l.card && l.card.type) || '');
      return /\bland\b/.test(ty) && new RegExp('\\b' + t + '\\b').test(ty);
    });
  }
  function canItBlock(a, b) {
    if (!a || !b || !a.card || !b.card) return true;
    if (unblockable(a)) return false;
    if (landwalkBlocked(a, b)) return false;
    if (b && b._suspect) return false;   /* suspected creature can't block */
    if (/can'?t block\b/.test(low(enText(b.card)))) return false;
    const ev = evasionOf(a);
    const bArt = /artifact/.test(low(b.card.type));
    if (ev === 'fear') return bArt || colsOf(b).includes('B');
    if (ev === 'intimidate') return bArt || colsOf(a).some(c => colsOf(b).includes(c));
    return true;
  }

  if (typeof aiBlocks === 'function') {
    const blocksBaseFn = aiBlocks;
    aiBlocks = function (attackers, defP, atkP) {
      const res = blocksBaseFn.apply(this, arguments) || {};
      try {
        Object.keys(res).forEach(id => {
          const a = (atkP && atkP.bf || []).find(x => x.id === +id);
          const b = (defP && defP.bf || []).find(x => x.id === res[id]);
          if (a && b && !canItBlock(a, b)) delete res[id];
        });
      } catch (e) {}
      return res;
    };
  }

  if (typeof startBlocks === 'function') {
    const startBlocksFn = startBlocks;
    startBlocks = function (attackers) {
      startBlocksFn.apply(this, arguments);
      try {
        const map = new Map((attackers || []).map(a => [a.id, a]));
        document.querySelectorAll('#jBlockList select').forEach(sel => {
          const a = map.get(+sel.dataset.blk);
          if (!a) return;
          [...sel.options].forEach(o => {
            if (!o.value) return;
            const b = (G.you.bf || []).find(x => x.id === +o.value);
            if (b && !canItBlock(a, b)) o.remove();
          });
          if (sel.options.length <= 1) sel.disabled = true;
        });
      } catch (e) {}
    };
  }

  /* ============================================================
     7 · CONTADORES Y EXILIO GENÉRICOS
     ============================================================ */
  const numOf = s => /^\d+$/.test(String(s)) ? +s : (NUMW[s] || 1);
  const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

  function handleCounters(P, oracle, srcName) {
    const o = low(oracle);
    if (!/counter/.test(o) || !/[+-]\d\/[+-]\d/.test(o)) return oracle;
    const F = others(P);
    /* los contadores van aparte de los bonus temporales desde `addCtr` */
    const put = (x, n) => {
      if (!x) return;
      if (typeof addCtr === 'function') { addCtr(x, n); return; }
      x.a = (x.a || 0) + n; x.b = (x.b || 0) + n;
    };
    /* +1/+1 a cada criatura propia */
    let m = o.match(/put (?:a|one|two|three|four|five|\d+|x) \+1\/\+1 counters? on each (?:other )?creature you control/);
    if (m) {
      const n = numOf(m[1] === 'x' ? 1 : m[1]);
      (P.bf || []).filter(isCrea).forEach(x => put(x, n));
      log(T('r.counters', { n, t: 'todas tus criaturas' }), who(P));
      return stripClause(oracle, /put (?:a|one|two|three|four|five|\d+|x) \+1\/\+1 counters? on each (?:other )?creature you control[^.]*\.?/i);
    }
    /* +1/+1 a «up to two target creatures» (Gird for Battle y similares) */
    m = o.match(/put (?:a|one|two|three|four|five|\d+) \+1\/\+1 counters? on (?:each of )?up to (one|two|three|four|\d+) target creatures?/);
    if (m) {
      const n = Math.min(8, numOf(m[1] === 'x' ? 1 : m[1]));
      /* «up to two target creatures» (Forge: ValidTgts$ Creature): cualquiera,
         primero las tuyas y luego las del rival */
      const pool = (P.bf || []).filter(isCrea).sort((a, b) => pOf(b) - pOf(a))
        .concat((F.bf || []).filter(isCrea).sort((a, b) => pOf(b) - pOf(a)));
      const chosen = [];
      const first = G._manualTarget && pool.indexOf(G._manualTarget) >= 0 ? G._manualTarget : null;
      if (first) chosen.push(first);
      pool.forEach(x => { if (chosen.length < n && x !== first) chosen.push(x); });
      chosen.forEach(x => put(x, 1));
      if (chosen.length) log(T('r.counters', { n: chosen.length, t: 'tus criaturas' }), who(P));
      try { checkDeaths(); } catch (e) {}
      return stripClause(oracle, /put (?:a|one|two|three|four|five|\d+) \+1\/\+1 counters? on (?:each of )?up to (?:one|two|three|four|\d+) target creatures?[^.]*\.?/i);
    }
    /* -1/-1 a cada criatura (todas) */
    m = o.match(/put (?:a|one|two|three|\d+) -1\/-1 counters? on each creature/);
    if (m) {
      const n = numOf(m[1]);
      [...(P.bf || []), ...(F.bf || [])].filter(isCrea).forEach(x => put(x, -n));
      try { checkDeaths(); } catch (e) {}
      return stripClause(oracle, /put (?:a|one|two|three|\d+) -1\/-1 counters? on each creature[^.]*\.?/i);
    }
    /* -1/-1 a un objetivo */
    m = o.match(/put (?:a|one|two|three|\d+) -1\/-1 counters? on (?:target|up to one target) creature/);
    if (m) {
      const n = numOf(m[1]);
      const pool = (F.bf || []).filter(isCrea);
      if (P === G.you && !autoPilot() && pool.length > 1) {
        picker(T('r.counters', { n, t: 'criaturas rivales' }),
          T('r.sacPickSub', { c: srcName }),
          pool.map(x => ({ label: `${cardNameOf(x.card)} · ${pOf(x)}/${tOf(x)}`, tip:cardNameOf(x.card), img:(typeof cardImg==='function'?cardImg(x.card):'') })),
          i => { const tg=pool[i]; if(tg)put(tg,-n); try{checkDeaths();renderBoard()}catch(e){} });
      } else {
        const tg = pool.sort((a,b)=>valOf(a)-valOf(b))[0] || null;
        if (tg) put(tg, -n);
        try { checkDeaths(); } catch (e) {}
      }
      return stripClause(oracle, /put (?:a|one|two|three|\d+) -1\/-1 counters? on (?:target|up to one target) creature[^.]*\.?/i);
    }
    /* «reparte N contadores» entre tus criaturas */
    m = o.match(/distribute (?:two|three|four|\d+) \+1\/\+1 counters?/);
    if (m) {
      let left = numOf(m[1]);
      (P.bf || []).filter(isCrea).sort((a, b) => pOf(b) - pOf(a)).forEach(x => {
        if (left <= 0) return;
        put(x, 1); left--;
      });
      return stripClause(oracle, /distribute (?:two|three|four|\d+) \+1\/\+1 counters?[^.]*\.?/i);
    }
    return oracle;
  }

  /* exilio de tipos que el motor no contemplaba (artefacto, encantamiento, tierra) */
  function handleExile(P, oracle, srcName) {
    const o = low(oracle);
    const F0 = others(P);
    const take = (tg) => {
      if (!tg) return;
      F0.bf = F0.bf.filter(x => x !== tg);
      F0.bf.forEach(y => { if (y.equipTo === tg.id) y.equipTo = null; });
      if (!tg.token) F0.exile.push(tg.name);
      try { if (typeof G !== 'undefined' && G) G._leftBattlefieldThisTurn = true; } catch (e) {}
      log(T('r.exile', { c: srcName, t: cardNameOf(tg.card) }), who(P));
      try { checkDeaths(); renderBoard(); } catch (e) {}
    };
    /* «exile target permanent with mana value 1» (Isolate) */
    const mv = o.match(/exile target ((?:nonland )?(?:permanent|creature)) with (?:mana value|converted mana cost) (\d+|x)/);
    if (mv) {
      const n = /^x$/i.test(mv[2]) ? 0 : +mv[2];
      const pool = (F0.bf || []).filter(x => (!/nonland/.test(mv[1]) || !isLnd(x)) &&
        (/permanent/.test(mv[1]) ? !isLnd(x) : isCrea(x)) && (Number(x.card && x.card.cmc) || 0) === n);
      if (P === G.you && pool.length > 1) {
        picker(T('r.exile', { c: srcName, t: 'permanent' }), T('r.sacPickSub', { c: srcName }),
          pool.map(x => ({ label: `${cardNameOf(x.card)} · ${pOf(x)}/${tOf(x)}`, tip: cardNameOf(x.card), img: (typeof cardImg === 'function' ? cardImg(x.card) : '') })),
          i => take(pool[i]));
      } else {
        take(pool[0] || null);
      }
      return stripClause(oracle, /exile target (?:nonland )?(?:permanent|creature) with (?:mana value|converted mana cost) [^.]*\.?/i);
    }
    /* «exile target player's graveyard» (Angel of Finality) */
    if (/exile (?:target|that) (?:player|opponent)'?s graveyard/.test(o)) {
      const gone = (F0.gy || []).length;
      (F0.gy || []).forEach(nm => { if (!(F0.exile || []).includes(nm)) F0.exile.push(nm); });
      F0.gy = [];
      log(T('r.exile', { c: srcName, t: F0.name || 'the graveyard' }), who(P));
      try { checkDeaths(); renderBoard(); } catch (e) {}
      return stripClause(oracle, /exile (?:target|that) (?:player|opponent)'?s graveyard[^.]*\.?/i);
    }
    /* «exile target attacking or blocking creature» (Devouring Light) */
    if (/exile target (?:an )?attacking (?:or blocking )?creature/.test(o)) {
      const pool = (F0.bf || []).filter(x => x.attacking || x.blocking);
      if (P === G.you && pool.length > 1) {
        picker(T('r.exile', { c: srcName, t: 'creature' }), T('r.sacPickSub', { c: srcName }),
          pool.map(x => ({ label: `${cardNameOf(x.card)} · ${pOf(x)}/${tOf(x)}`, tip: cardNameOf(x.card), img: (typeof cardImg === 'function' ? cardImg(x.card) : '') })),
          i => take(pool[i]));
      } else {
        take(pool.sort((a, b) => (valOf(b) - valOf(a)))[0] || null);
      }
      return stripClause(oracle, /exile target (?:an )?attacking (?:or blocking )?creature[^.]*\.?/i);
    }
    if (!/exile target (artifact|enchantment|land|nonland permanent|creature or planeswalker)/.test(o)) return oracle;
    const F = others(P);
    const want = (o.match(/exile target (artifact|enchantment|land|nonland permanent|creature or planeswalker)/) || [])[1] || 'permanent';
    const pool = (F.bf || []).filter(x => (want === 'permanent' || want === 'nonland permanent')
      ? (want === 'permanent' || !isLnd(x)) : typeOf(x).includes(want.split(' ')[0]));
    let tg=null;
    if (P === G.you && pool.length > 1) {
      picker(T('r.exile', { c: srcName, t: want }),
        T('r.sacPickSub', { c: srcName }),
        pool.map(x => ({ label:`${cardNameOf(x.card)} · ${pOf(x)}/${tOf(x)}`, tip:cardNameOf(x.card), img:(typeof cardImg==='function'?cardImg(x.card):'') })),
        i => {
          const chosen=pool[i]; if(!chosen)return;
          F.bf=F.bf.filter(x=>x!==chosen);
          F.bf.forEach(y=>{if(y.equipTo===chosen.id)y.equipTo=null});
          if(!chosen.token)F.exile.push(chosen.name);
          log(T('r.exile',{c:srcName,t:cardNameOf(chosen.card)}),who(P));
          try{checkDeaths();renderBoard()}catch(e){}
        });
      return stripClause(oracle, /exile target[^.]*\.?/i);
    }
    tg = pool.sort((a, b) => (valOf(a) - valOf(b)))[0] || (F.bf || []).filter(isCrea)[0];
    if (!tg) return stripClause(oracle, /exile target[^.]*\.?/i);
    F.bf = F.bf.filter(x => x !== tg);
    F.bf.forEach(y => { if (y.equipTo === tg.id) y.equipTo = null; });
    if (!tg.token) F.exile.push(tg.name);
    log(T('r.exile', { c: srcName, t: cardNameOf(tg.card) }), who(P));
    return stripClause(oracle, /exile target[^.]*\.?/i);
  }

  /* «Target opponent mills seven cards» (Mind Sculpt): el motor solo muele al
     lanzador y solo con números de una cifra; aquí se muele al objetivo. */
  function handleMill(P, oracle, srcName) {
    const o = low(oracle);
    const m = o.match(/(target|each|that) (?:player|opponent)s? mills? (x|a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+) cards?/);
    if (!m) return oracle;
    const n = m[2].toLowerCase() === 'x' ? millX(P, o) : numOf(m[2]);
    const F = others(P);
    const targets = m[1] === 'each' ? [P, F] : [F];
    targets.forEach(tp => {
      if (!tp) return;
      millCards(tp, n);
      try {
        if (typeof logLine === 'function' && typeof t === 'function') logLine(t('game.mill', { p: tp.name, n }), who(P));
      } catch (e) {}
    });
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return stripClause(oracle, /(?:target|each|that) (?:player|opponent)s? mills? (?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+) cards?[^.]*\.?/i);
  }

  /* phasing · «Phases out» (Forge: Phasing.java). El permanente sale de la mesa hasta el
     próximo paso de desginar de su controlador: se guarda en `P.phasedOut` y vuelve
     en `untapAll`, que es el comienzo de su turno. Cartas del pool que lo usan:
     Teferi, Master of Time (−3), Teferi, Timeless Voyager (−8) y el capítulo I de
     The City on the Edge of Forever. */
  function phasedOut(P) { return (P.phasedOut = P.phasedOut || []); }

  function phaseOutPermanent(P, perm) {
    if (!P || !perm || !Array.isArray(P.bf)) return false;
    const i = P.bf.indexOf(perm);
    if (i < 0) return false;
    P.bf.splice(i, 1);
    perm.tapped = false;
    perm.phased = true;
    phasedOut(P).push(perm);
    return true;
  }

  function phaseInAll(P) {
    const back = phasedOut(P);
    if (!back.length) return 0;
    const n = back.length;
    back.forEach(perm => { perm.phased = false; perm.tapped = false; P.bf.push(perm); });
    P.phasedOut = [];
    return n;
  }

  function handlePhase(P, oracle, srcName) {
    if (!/\bphase[sd]? out\b/i.test(oracle)) return oracle;
    const foe = others(P);
    const isArt = x => /artifact/i.test(String(x && x.card && x.card.type || ''));
    let done = 0;
    const sweep = (Q, pred) => (Q && Q.bf || []).slice()
      .forEach(x => { if (pred(x) && phaseOutPermanent(Q, x)) done++; });
    const best = (Q, pred) => (Q && Q.bf || []).filter(pred)
      .sort((a, b) => (valOf(b) || 0) - (valOf(a) || 0))[0];
    if (/all (?:artifacts? and creatures?|permanents?|creatures?|artifacts?) phase out/i.test(oracle)) {
      [P, foe].forEach(Q => sweep(Q, x => isCrea(x) || isArt(x)));
    } else if (/each (?:creature|permanent)[^.]*opponent controls phases out/i.test(oracle)) {
      sweep(foe, isCrea);
    } else if (/target (?:creature|permanent)[^.]*you don'?t control phases out/i.test(oracle)) {
      /* una sola criatura objetivo: se coge la mejor del rival (aquí no hay selector) */
      const x = best(foe, isCrea);
      if (x && phaseOutPermanent(foe, x)) done++;
    } else if (/target (?:creature|permanent)[^.]*you control phases out/i.test(oracle)) {
      const x = best(P, isCrea);
      if (x && phaseOutPermanent(P, x)) done++;
    }
    if (!done) return oracle;
    try {
      if (typeof logLine === 'function' && typeof t === 'function') logLine(t('game.phaseOut', { n: done }), who(P));
    } catch (e) {}
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return stripClause(oracle, /\b(?:all|each|target)?[^.]*phase[sd]? out[^.]*\.?/i);
  }

  /* Cuánto vale la X de «mills X cards»: la cláusula «where X is …» dice de qué.
     Sin cláusula reconocida, 1 (lo mínimo que imprime el corpus). */
  function millX(P, o) {
    const t = low(o);
    try {
      if (/number of lands you control/.test(t)) return (P.bf || []).filter(x => isLand(x)).length;
      if (/creature cards? in your graveyard/.test(t)) {
        return (P.gy || []).filter(nm => {
          const c = (typeof cardOfSafe === 'function') ? cardOfSafe(nm) : null;
          return c && c.creature;
        }).length;
      }
      if (/cards? in your graveyard/.test(t)) return (P.gy || []).length;
      if (/cards? in (?:their|your opponents?) hands?/.test(t)) {
        return (others(P).hand || []).length;
      }
      if (/charge counters/.test(t)) return 1;
      const num = t.match(/where x is (?:the )?number of ([a-z ]+)/);
      if (num) {
        const what = num[1].trim();
        const n = (P.bf || []).filter(x => {
          const ty = low(x.card && x.card.type), nm2 = low(x.card && x.card.name);
          return ty.indexOf(what.replace(/s$/, '')) >= 0 || nm2.indexOf(what.replace(/s$/, '')) >= 0;
        }).length;
        if (n) return n;
      }
    } catch (e) {}
    return 1;
  }

  /* «Target player discards two cards» / «Each opponent discards two cards»:
     el motor solo descarta una carta por objetivo, sea cual sea el número.
     Forge: DiscardEffect con NumCards. */
  function handleDiscardMore(P, oracle, srcName) {
    const o = low(oracle);
    const m = o.match(/(target player|target opponent|each opponent|each player|that player|you) discards? (two|three|four|five|six|seven|eight|nine|ten|\d+) cards?/);
    if (!m) return oracle;
    const n = /^\d+$/.test(m[2]) ? +m[2] : (numOf(m[2]) || 1);
    if (n <= 1) return oracle;
    const who2 = m[1];
    const targets = /each opponent|each player/.test(who2)
      ? (/each player/.test(who2) ? [P, others(P)] : [others(P)])
      : (/you/.test(who2) ? [P] : [others(P)]);
    targets.forEach(Q => {
      if (!Q) return;
      for (let i = 0; i < n; i++) {
        if (!(Q.hand || []).length) break;
        try { discardOne(Q); } catch (e) {}
      }
    });
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return stripClause(oracle, /(?:target player|target opponent|each opponent|each player|that player|you) discards? (?:two|three|four|five|six|seven|eight|nine|ten|\d+) cards?[^.]*\.?/i);
  }

  /* «Exile target card from a graveyard»: el motor solo exilia permanentes
     y, a veces, el cementerio entero (Angel of Finality). Aquí se exilia
     una carta concreta del cementerio del rival. Forge: ChangeZone. */
  function handleExileCardFromGrave(P, oracle, srcName) {
    const o = low(oracle);
    const m = o.match(/exile (?:up to (one|two|three|four|five|\d+) )?target (?:card|cards) from (?:a|target player'?s|that player'?s|your|an opponent'?s) graveyard/);
    if (!m) return oracle;
    const n = m[1] ? (/^\d+$/.test(m[1]) ? +m[1] : (numOf(m[1]) || 1)) : 1;
    const F = others(P);
    const taken = (F.gy || []).slice(0, n);
    taken.forEach(nm => {
      F.gy = (F.gy || []).filter(x => x !== nm);
      if (!(F.exile || []).includes(nm)) (F.exile = F.exile || []).push(nm);
    });
    try { log(T('r.exile', { c: srcName, t: taken.length ? taken.join(', ') : 'card' }), who(P)); } catch (e) {}
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return stripClause(oracle, /exile (?:up to (?:one|two|three|four|five|\d+) )?target (?:card|cards) from (?:a|target player'?s|that player'?s|your|an opponent'?s) graveyard[^.]*\.?/i);
  }

  /* «Target creature gets +N/+M until end of turn»: el motor sumaba a `a`/`b` sin
     marca temporal, así que el bono se quedaba pegado para siempre. Aquí se aplica
     con tempBoostP/T (clearTemp los devuelve al cambiar de turno) y el texto se
     recorta para que el motor no lo aplique por segunda vez. */
  function singlePump(P, oracle, srcName) {
    if (/choose one/i.test(String(oracle || ''))) return oracle;
    const o = low(oracle);
    const m = o.match(/(?:up to one |another )?target creature(?: you control)? gets? \+(\d+)\/\+(\d+) until end of turn/);
    if (!m) return oracle;
    const mine = (P.bf || []).filter(isCrea);
    if (!mine.length) return oracle;
    let tgt = (G._manualTarget && mine.indexOf(G._manualTarget) >= 0) ? G._manualTarget : null;
    if (!tgt && typeof bestTargets === 'function') {
      const bt = bestTargets(P, 'self');
      if (bt && bt[0] && mine.indexOf(bt[0]) >= 0) tgt = bt[0];
    }
    if (!tgt) tgt = mine.slice().sort((a, b) => pOf(b) - pOf(a))[0];
    const dp = +m[1], dt = +m[2];
    tgt.a = (tgt.a || 0) + dp;
    tgt.b = (tgt.b || 0) + dt;
    tgt.tempBoostP = (tgt.tempBoostP || 0) + dp;
    tgt.tempBoostT = (tgt.tempBoostT || 0) + dt;
    try { log(T('game.pump', { c: srcName, t: cardNameOf(tgt.card), a: dp, b: dt }), who(P)); } catch (e) {}
    try { renderBoard(); } catch (e) {}
    return stripClause(oracle, /(?:up to one |another )?target creature(?: you control)? gets? \+\d+\/\+\d+ until end of turn[^.]*\.?/i);
  }
  /* «Creatures you control get +N/+M until end of turn» (Inspired Charge, Sanctified
     Charge, Sunblade Elf, Ampryn Tactician…). El motor solo pumpea un objetivo, así que
     el pump en equipo se perdía: el hechizo se resolvía sin tocar a nadie. tempBoost lo
     devuelve al cambiar de turno (clearTemp del tablero) cuando el bono es simétrico. */
  function teamPump(P, oracle, srcName) {
    if (/choose one/i.test(String(oracle || ''))) return oracle;
    const o = low(oracle);
    /* «Creature tokens you control get +2/+2»: entre «creatures» y «you
       control» puede ir una palabra que filtre (Intangible Virtue y similares) */
    const m = o.match(/((?:[a-z]+ )*?)creatures?((?: [a-z]+)*) you control gets? \+(\d+)\/\+(\d+)/);
    if (!m) return oracle;
    /* La cola puede llevar varias palabras clave («… and gain indestructible and
       haste until end of turn»), así que se miran 90 caracteres y no 40. */
    const tail = o.slice(m.index + m[0].length, m.index + m[0].length + 90);
    if (!/until end of turn/.test(tail)) return oracle;
    let q = (m[1] || '') + (m[2] || '');
    const cut = Math.max(q.lastIndexOf('.'), q.lastIndexOf(';'), q.lastIndexOf('\n'));
    if (cut >= 0) q = q.slice(cut + 1);
    q = q.trim();
    const dp = +m[3], dt = +m[4];
    /* «… get +1/+0 and gain haste until end of turn»: las palabras clave del
       mismo trozo se dan a los mismos bichos (si no, el trozo no se quitaba y
       el motor decía «se resuelve sin efecto»). */
    const seg = o.slice(m.index, m.index + 140);
    const kwm = seg.match(/and gains? ([a-z ,]+?) until end of turn/);
    const kws = kwm ? kwm[1].split(/,?\s*and\s+|\s*,\s*/).map(s => s.trim())
      .filter(s => s && /^[a-z]+(?: [a-z]+)?$/.test(s)) : [];
    const COL = { white: 'w', blue: 'u', black: 'b', red: 'r', green: 'g' };
    const ok = x => {
      const t = low(x.card && x.card.type);
      const ci = ((x.card && x.card.ci) || []).map(c => low(c));
      const words = q.split(/\s+/).filter(Boolean);
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (w === 'other' || w === 'each' || w === 'all' || w === 'your' || w === 'creature' || w === 'creatures') continue;
        if (w === 'attacking') { if (!(x.attacking || (typeof G !== 'undefined' && G && Array.isArray(G.attackers) && G.attackers.indexOf(x) >= 0))) return false; continue; }
        if (w === 'tapped') { if (!x.tapped) return false; continue; }
        if (w === 'untapped') { if (x.tapped) return false; continue; }
        if (w === 'token' || w === 'tokens') { if (!x.token) return false; continue; }
        if (w === 'nontoken' || w === 'non-token') { if (x.token) return false; continue; }
        if (COL[w]) { if (ci.indexOf(COL[w]) < 0) return false; continue; }
        if (w === 'artifact') { if (t.indexOf('artifact') < 0) return false; continue; }
        if (w === 'legendary') { if (t.indexOf('legendary') < 0) return false; continue; }
        if (t.indexOf(w) < 0) return false;
      }
      return true;
    };
    (P.bf || []).filter(isCrea).forEach(x => {
      if (/\bother\b/.test(q) && srcName && cardNameOf(x.card) === srcName) return;
      if (!ok(x)) return;
      x.a = (x.a || 0) + dp;
      x.b = (x.b || 0) + dt;
      x.tempBoostP = (x.tempBoostP || 0) + dp;
      x.tempBoostT = (x.tempBoostT || 0) + dt;
      kws.forEach(w => {
        const have = ((x.card && x.card.kw) || []).map(low);
        if (have.indexOf(w) < 0) x.card = Object.assign({}, x.card, { kw: ((x.card && x.card.kw) || []).concat([w]) });
        x.tempKw = (x.tempKw || []).concat([w]);
      });
      try { log(T('game.pump', { c: srcName, t: cardNameOf(x.card), a: dp, b: dt }), who(P)); } catch (e) {}
    });
    try { renderBoard(); } catch (e) {}
    return stripClause(oracle, /(?:[a-z]+ )*creatures?(?: [a-z]+)* you control gets? \+\d+\/\+\d+(?: and gains? [^.]*?)? until end of turn[^.]*\.?/i);
  }
  /* «X fights Y» (Hunt the Weak). Forge: DB$ Fight | Defined$ ParentTarget |
     ValidTgts$ Creature.YouDontCtrl → cada una hace daño igual a su fuerza a
     la otra, y el contador previo («Put a +1/+1 counter on target creature you
     control») */
  function handleFight(P, oracle, srcName) {
    const o = low(oracle);
    if (!/fights? (?:target|up to one target|another target) creature/.test(o)) return oracle;
    const F = others(P);
    const mine = (P.bf || []).filter(isCrea);
    const theirs = (F.bf || []).filter(isCrea);
    if (!mine.length || !theirs.length) return oracle;
    /* el mismo criterio que usa el motor para «target creature you control» */
    let me = (G._manualTarget && mine.indexOf(G._manualTarget) >= 0) ? G._manualTarget : null;
    if (!me && typeof bestTargets === 'function') {
      const bt = bestTargets(P, 'self');
      if (bt && bt[0] && mine.indexOf(bt[0]) >= 0) me = bt[0];
    }
    if (!me) me = mine.slice().sort((a, b) => pOf(b) - pOf(a))[0];
    let foe = (G._manualTarget && theirs.indexOf(G._manualTarget) >= 0) ? G._manualTarget : null;
    if (!foe && typeof bestTargets === 'function') {
      const bt = bestTargets(P, 'foe');
      if (bt && bt[0] && theirs.indexOf(bt[0]) >= 0) foe = bt[0];
    }
    if (!foe) foe = theirs.slice().sort((a, b) => valOf(b) - valOf(a))[0];
    let text = oracle;
    /* «gets +N/+N until end of turn» antes de pelear: cuenta para el daño */
    const bump = o.match(/(?:gets|get) \+(\d+)\/\+(\d+) until end of turn/);
    if (bump) {
      me.a = (me.a || 0) + (+bump[1]);
      me.b = (me.b || 0) + (+bump[2]);
      try { log(T('game.pump', { c: srcName, t: cardNameOf(me.card), a: bump[1], b: bump[2] }), who(P)); } catch (e) {}
      text = stripClause(text, /(?:target creature you control |it )?(?:gets|get) \+\d+\/\+\d+ until end of turn[^.]*\.?/i);
    }
    const pre = o.match(/put (a|one|two|three|four|five|\d+) \+1\/\+1 counters? on target creature you control/);
    if (pre) {
      const n = numOf(pre[1]);
      if (typeof addCtr === 'function') addCtr(me, n);
      else { me.a = (me.a || 0) + n; me.b = (me.b || 0) + n; }
      try { log(T('r.counters', { n, t: cardNameOf(me.card) }), who(P)); } catch (e) {}
      text = stripClause(text, /put (?:a|one|two|three|four|five|\d+) \+1\/\+1 counters? on target creature you control[^.]*\.?/i);
    }
    me.dmg = (me.dmg || 0) + pOf(foe);
    foe.dmg = (foe.dmg || 0) + pOf(me);
    try {
      const head = (typeof LANG === 'string' && LANG === 'fr') ? 'Combat : '
        : ((typeof LANG === 'string' && LANG === 'en') ? 'Fight: ' : 'Pelea: ');
      log(head + cardNameOf(me.card) + ' ↔ ' + cardNameOf(foe.card), who(P));
    } catch (e) {}
    try { checkDeaths(); renderBoard(); } catch (e) {}
    text = stripClause(text, /(?:then |and )?(?:that|this|it) fights? (?:target|up to one target|another target) creature[^.]*\.?/i);
    text = stripClause(text, /fights? (?:target|up to one target|another target) creature[^.]*\.?/i);
    return text;
  }

  /* «Return a creature card from your graveyard to the battlefield, then return
     another creature card from your graveyard to your hand» (Blood for Bones).
     Forge: dos ChangeZone encadenados (Battlefield y luego Hand). El motor
     devolvía una sola y, como el texto lleva «to your hand», la mandaba a la mano. */
  function handleReanimate(P, oracle, srcName) {
    const o = low(oracle);
    if (!/from your graveyard to the battlefield/.test(o) || !/from your graveyard to your hand/.test(o)) return oracle;
    const taken = {};
    const pick = (re) => {
      const m = o.match(re);
      if (!m) return null;
      const type = m[1] ? m[1].replace(/s$/, '') : '';
      const ok = c => !type || type === 'permanent' || low(c && c.type).indexOf(type) >= 0;
      return (P.gy || []).slice()
        .map(nm => ({ nm, c: (typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null) }))
        .filter(e => e.c && !taken[e.nm] && ok(e.c))
        .sort((a, b) => (b.c.cmc || 0) - (a.c.cmc || 0))[0] || null;
    };
    const a = pick(/return (?:a|one|another|target)?\s*(creature|artifact|enchantment|permanent|land)?\s*cards? from your graveyard to the battlefield/);
    if (a && gyReturn(P, a.c, a.nm, false, false)) taken[a.nm] = 1;
    const b = pick(/return (?:another|a second|one other|a|one|target)?\s*(creature|artifact|enchantment|permanent|land)?\s*cards? from your graveyard to your hand/);
    if (b) gyReturn(P, b.c, b.nm, true, false);
    try { checkDeaths(); renderBoard(); } catch (e) {}
    let text = stripClause(oracle, /return (?:a|one|another|target)?\s*(?:creature|artifact|enchantment|permanent|land)?\s*cards? from your graveyard to the battlefield[^.]*\.?/i);
    text = stripClause(text, /return (?:another|a second|one other|a|one)?\s*(?:creature|artifact|enchantment|permanent|land)?\s*cards? from your graveyard to your hand[^.]*\.?/i);
    return text.replace(/^[,;\s]*then[,;\s]*/i, '').trim();
  }

  /* ============================================================
     8 · COSTE MENOS Y FICHAS CON HABILIDAD
     ============================================================ */
  /* Reducción de coste como en Forge: la estática del permanente
     (`S:Mode$ ReduceCost | ValidCard$ Creature.powerGE4 | Amount$ 2`) se aplica
     a los hechizos que lanzas mientras está en el campo, y «This spell costs
     {N} less…» solo al propio hechizo. Antes se aplicaba la línea del propio
     texto a cualquier carta, así que un Jace's Sanctum lanzado costaba 1 menos
     y Goreclaw se reducía a sí mismo desde la mano. */
  const costBase = costOf;
  costOf = function (card) {
    const c = costBase.apply(this, arguments);
    try {
      const P = (G && G.turn === 'you' ? G.you : G.ai);
      const o = low(card && enText(card));
      const ty = low(card && card.type);
      const isCrea = /creature/.test(ty) || !!(card && card.creature);
      const isIn = /instant/.test(ty), isSor = /sorcery/.test(ty);
      const isArt = /artifact/.test(ty), isEnc = /enchantment/.test(ty);
      /* ¿la condición de la estática casa con el hechizo que se lanza? */
      const okFor = (txt) => {
        const powc = txt.match(/creature spells you cast with power (\d+) or greater/);
        if (powc) return isCrea && ((card && card.pow) || 0) >= +powc[1];
        if (/instant (?:and|or) sorcery spells you cast|instant and sorcery spells you cast/.test(txt)) return isIn || isSor;
        if (/instant spells you cast/.test(txt)) return isIn;
        if (/sorcery spells you cast/.test(txt)) return isSor;
        if (/creature spells you cast/.test(txt)) return isCrea;
        if (/artifact spells you cast/.test(txt)) return isArt;
        if (/enchantment spells you cast/.test(txt)) return isEnc;
        if (/noncreature spells you cast/.test(txt)) return !isCrea;
        return true;
      };
      const ctrl = (txt) => {
        const cond = txt.match(/if you control (?:a|an|at least one) ([a-z]+)/);
        if (!cond) return true;
        return !!(P && P.bf && P.bf.some(x => !isLnd(x) && typeOf(x).includes(cond[1])));
      };
      let less = 0;
      const self = o.match(/this spell costs? \{(\d+)\} less/);
      if (self && ctrl(o)) less += +self[1];
      if (P && P.bf) P.bf.forEach(perm => {
        const po = low(perm.card && enText(perm.card));
        if (!/spells you cast[^.]*costs? \{\d+\} less/.test(po)) return;
        const m2 = po.match(/spells you cast[^.]*?costs? \{(\d+)\} less/);
        if (!m2 || !okFor(po) || !ctrl(po)) return;
        less += +m2[1];
      });
      if (less && c.generic > 0) c.generic = Math.max(0, c.generic - less);
    } catch (e) {}
    return c;
  };

  function upgradeToken(perm, spec) {
    if (!perm || !perm.card) return;
    const nm = low((spec && spec.name) || perm.card.tok || perm.card.name);
    if (/treasure/.test(nm)) {
      perm.card.oracle = 'Add one mana of any color.';
      perm.card.prod = ['W', 'U', 'B', 'R', 'G'];
      perm.card.ci = ['W', 'U', 'B', 'R', 'G'];
    } else if (/clue/.test(nm)) {
      perm.card.oracle = '{2}, Sacrifice this artifact: Draw a card.';
    } else if (/food/.test(nm)) {
      perm.card.oracle = '{2}, Sacrifice this artifact: You gain 3 life.';
    }
  }
  if (typeof spawnToken === 'function') {
    const spawnBase2 = spawnToken;
    spawnToken = function (P, spec) {
      const perm = spawnBase2.apply(this, arguments);
      try { upgradeToken(perm, spec); } catch (e) {}
      return perm;
    };
  }

  /* ============================================================
     9 · COSTE ADICIONAL: «As an additional cost… sacrifice»
     ============================================================ */
  if (typeof playFromHand === 'function') {
    const playBase = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      let paidSac = false;
      try {
        const foe=P===G.you?G.ai:G.you;
        if(P&&foe&&foe._counterReady&&!asCommander&&idx>=0){
          const name=P.hand[idx];
          const card=typeof cardOfSafe==='function'?cardOfSafe(name):null;
          if(card&&!card.land){
            foe._counterReady=false;
            P.hand.splice(idx,1);
            P.gy=P.gy||[];
            P.gy.push(name);
            log(((typeof LANG==='string'&&LANG==='fr')?'Sort contré : ':((typeof LANG==='string'&&LANG==='en')?'Spell countered: ':'Hechizo contrarrestado: '))+cardNameOf(card),who(P));
            try{renderBoard()}catch(e){}
            return false;
          }
        }
      } catch(e){}
      try {
        if (P && !asCommander && idx >= 0) {
          const card = typeof cardOfSafe === 'function' ? cardOfSafe(P.hand[idx]) : null;
          const o = low(card && enText(card));
          const add = o.match(/as an additional cost to (?:cast|activate)[^.]*?sacrifice ([a-z ]{3,24})/);
          const modalLike = /\{x\}/i.test(String((card && card.mana) || '')) || /choose (one|two|one or both|up to one)/i.test(o);
          if (add && !modalLike) {
            const what = add[1].trim().split(' ')[0];
            const victim = pickVictim(P, what === 'a' ? 'creature' : what);
            if (!victim) {
              if (P === G.you && typeof toast === 'function') toast(T('r.needSac', { c: cardNameOf(card) }));
              return false;
            }
            sacrifice(P, victim);
            paidSac = true;
          }
        }
      } catch (e) {}
      /* el coste ya está cobrado: applySpell no debe cobrarlo otra vez */
      sacCostPending = paidSac;
      try { return playBase.apply(this, arguments); }
      finally { sacCostPending = false; }
    };
  }

  /* 「Whenever one or more +1/+1 counters are put on CARDNAME, …」 (Benthic
     Biomancer; Forge: T:Mode$ CounterAddedOnce | CounterType$ P1P1). El motor
     no lo dispara: se comparan los contadores antes y después del hechizo. */
  function runCounterTriggers(before) {
    if (!before || typeof G === 'undefined' || !G.you) return;
    const all = [].concat(G.you.bf || [], G.ai.bf || []);
    all.forEach(x => {
      const now = (x.a || 0) + (x.b || 0), was = before.get(x.id);
      if (was === undefined || now <= was) return;
      const o = low(x.card && enText(x.card));
      const m = o.match(/whenever one or more \+1\/\+1 counters are put on ([^,.]{1,60}),\s*([^.]*)/);
      if (!m) return;
      const subject = m[1].trim();
      const selfName = low(x.card && x.card.name);
      if (subject !== 'this creature' && subject !== 'it' && subject !== selfName) return;
      const eff = m[2];
      const owner = (G.you.bf || []).indexOf(x) >= 0 ? G.you : G.ai;
      try { log(cardNameOf(x.card) + ' → ' + eff.trim(), owner === G.you ? 'you' : 'ai'); } catch (e) {}
      if (/draw (?:a|one|\d+) cards?/.test(eff) && typeof draw === 'function') {
        try { draw(owner, 1); } catch (e) {}
      }
      if (/discard (?:a|one|\d+) cards?/.test(eff) && typeof discardOne === 'function') {
        try { discardOne(owner); } catch (e) {}
      }
      try { renderBoard(); } catch (e) {}
    });
  }

  /* ---------- «Whenever you gain life» (Vito y similares) ----------
     Las capas de los tableros ya disparan el texto del disparador, pero el
     motor no sabía cuánto se había ganado: «loses that much life» se quedaba en
     nada. Aquí se mide la vida ganada y se aplica la pérdida al rival. */
  if (typeof applySpell === 'function' && typeof G !== 'undefined') {
    const lifeBase = applySpell;
    applySpell = function (P, card, srcName, quiet) {
      const before = P ? (P.life || 0) : 0;
      /* potencia de Ajani's Pridemate y similares antes de que el motor dispare
         sus propios «whenever you gain life» (solo en s/c/b); si no sube, el
         motor no lo hizo (captain) y lo hacemos aquí. */
      const pridBefore = new Map();
      (P && P.bf || []).forEach(perm => {
        const o = String((perm.card && enText(perm.card)) || '');
        if (/whenever you gain life/i.test(o) && /put a \+1\/\+1 counter on (?:this creature|it)/i.test(o)) {
          pridBefore.set(perm.id, perm.ctr || 0);
        }
      });
      /* «Whenever one or more +1/+1 counters are put on ~» (Benthic Biomancer):
         foto de los contadores de todas las criaturas para dispararlo después. */
      const cntBefore = new Map();
      try {
        [...(G.you.bf || []), ...(G.ai.bf || [])].forEach(x => cntBefore.set(x.id, (x.ctr || 0) + (x.mctr || 0)));
      } catch (e) {}
      const r = lifeBase.apply(this, arguments);
      try { runCounterTriggers(cntBefore); } catch (e) {}
      const lost = P ? before - (P.life || 0) : 0;
      if (lost > 0) {
        try { triggerLifeLost(P, lost); } catch (e) {}
      }
      let gained = settleGain(P, P ? (P.life || 0) - before : 0);
      if (gained > 0 && P && (P.bf || []).some(perm =>
        /angel of vitality/i.test(cardNameOf(perm.card)) ||
        /if you would gain life/i.test(low(perm.card && enText(perm.card)))
      )) {
        P.life += 1;
        gained += 1;
      }
      if (gained > 0) {
        (P && P.bf || []).forEach(perm => {
          const o = String((perm.card && enText(perm.card)) || '');
          if (!/whenever you gain life/i.test(o) || !/put a \+1\/\+1 counter on (?:this creature|it)/i.test(o)) return;
          const prev = pridBefore.get(perm.id);
          if (prev !== undefined && (perm.ctr || 0) > prev) return;   /* ya lo hizo el motor */
          if (typeof addCtr === 'function') addCtr(perm, 1);
          else { perm.a = (perm.a || 0) + 1; perm.b = (perm.b || 0) + 1; }
          try { log(`${cardNameOf(perm.card)} gains a +1/+1 counter.`, who(P)); } catch (e) {}
        });
      }
      if (gained > 0) {
        try { triggerLifeGain(P, gained); } catch (e) {}   /* solo Vito y similares */
      }
      return r;
    };
    var triggerLifeGain = function (P, n) {
      const foe = P === G.you ? G.ai : G.you;
      if (!foe) return;
      (P.bf || []).forEach(perm => {
        const oracle = String((perm.card && enText(perm.card)) || '').replace(/\n/g, ' ');
        oracle.split(/\.\s+/).forEach(s => {
          const m = s.match(/^whenever you gain life,\s*(.+)$/i);
          if (!m) return;
          const eff = m[1];
          if (!/opponent loses that much life/i.test(eff)) return;
          foe.life -= n;
          try {
            if (typeof logLine === 'function' && typeof t === 'function') {
              logLine(t('game.lifeLost', { p: foe.name, n }), P === G.you ? 'you' : 'ai');
            }
          } catch (e) {}
          /* el drenaje podía dejar la vida por debajo de 0 sin cerrar la partida:
             se comprueba aquí, antes de que sigan disparándose más ganancias */
          try { if (typeof checkLife === 'function') checkLife(); } catch (e) {}
        });
      });
      try { if (typeof checkDeaths === 'function') checkDeaths(); } catch (e) {}
    };
    var triggerLifeLost = function(P,n){
      if(!P||n<=0)return;
      (P.bf||[]).forEach(perm=>{
        const oracle=String((perm.card&&enText(perm.card))||'').replace(/\n/g,' ');
        oracle.split(/\.\s+/).forEach(s=>{
          const m=s.match(/^whenever you lose life,\s*(.+)$/i);
          if(!m)return;
          const eff=m[1];
          try{applySpell(P,Object.assign({},perm.card,{oracle:eff}),cardNameOf(perm.card),true)}catch(e){}
        });
      });
      try{renderBoard()}catch(e){}
    };
  }

  /* disparadores de entrada de criatura que faltaban en el motor antiguo:
     Ajani's Welcome, Elas il-Kor y permanentes con «when another creature enters».
     Solo cuenta si el disparo dice «you gain N life»: «whenever a creature you
     control enters» también lo usan Impact Tremors, Season of Growth o Valor in
     Akros, que antes ganaban 1 vida de más por cada criatura. */
  const LIFE_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  function etbLifeGain(oracle) {
    let total = 0;
    String(oracle || '').replace(/\n/g, ' ').split(/\.\s+/).forEach(s => {
      if (!/whenever (?:a|another|one or more) creatures?\b/i.test(s)) return;
      if (/^alliance\b/i.test(s.trim())) return;      /* Alliance lo resuelve rules_more.js: no se cuenta dos veces */
      /* una criatura del rival no la ve este gancho: se dispara con el dueño */
      if (/\b(?:an?|each) opponent controls\b/i.test(s)) return;
      const eff = s.replace(/^[^,]*,\s*/, '');
      const m = eff.match(/\byou gain (\d+|one|two|three|four|five|six|seven|eight|nine|ten) life\b/i);
      if (!m) return;
      total += /^\d+$/.test(m[1]) ? +m[1] : (LIFE_WORDS[m[1].toLowerCase()] || 0);
    });
    return total;
  }
  if (typeof applyTrigger === 'function') {
    const etbBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = etbBase.apply(this, arguments);
      if (P && perm && kind === 'etb' && isCrea(perm)) {
        const triggerKey = 'etb:' + String(P.name || '') + ':' + String(perm.id || perm.name || '');
        if (perm._lifeEtbKey === triggerKey) return r;
        perm._lifeEtbKey = triggerKey;
        try { setTimeout(() => { perm._lifeEtbKey = ''; }, 50); } catch (e) {}
        (P.bf || []).forEach(src => {
          if (!src || src === perm || !src.card) return;
          const gain = etbLifeGain(low(enText(src.card) || ''));
          if (!gain) return;
          const got = gainLife(P, gain);
          try { log(`${cardNameOf(src.card)}: you gain ${gain} life.`, who(P)); } catch (e) {}
          if (got > 0) try { triggerLifeGain(P, got); } catch (e) {}
        });
      }
      return r;
    };
  }

  /* ---------- vida: Tainted Remedy ----------
     «If an opponent would gain life, that player loses that much life instead.»
     El motor suma vida en varios sitios, así que el reemplazo se aplica en los
     tres caminos que esta capa ya mide: la ganancia de un hechizo o habilidad
     (`settleGain`, recompone lo que el motor ya sumó), el vínculo vital del
     combate (también `settleGain`) y las ganancias que la propia capa suma
     (`gainLife`: disparos de entrada y mantenimiento). */
  function taintedRemedyOf(P) {
    const foe = others(P);
    if (!foe) return null;
    return (foe.bf || []).find(x => x && x.card && /if an opponent would gain life/i.test(low(enText(x.card)))) || null;
  }
  function taintedLoss(P, n, alreadyAdded, src) {
    P.life -= alreadyAdded ? n * 2 : n;   /* deshace lo ganado y lo cobra como pérdida */
    try { log(`${cardNameOf(src && src.card)}: ${P.name || ''} loses ${n} life instead.`, who(P)); } catch (e) {}
    try { if (typeof checkLife === 'function') checkLife(); } catch (e) {}
    return 0;
  }
  /* doblado de vida de las estáticas de mesa (Rhox Faithmender y similares) */
  function replaceGain(P, n) {
    try {
      if (typeof window !== 'undefined' && window.REPLACE && typeof window.REPLACE.gain === 'function') {
        const got = window.REPLACE.gain(P, n);
        if (typeof got === 'number' && isFinite(got) && got > 0) return got;
      }
    } catch (e) {}
    return n;
  }
  /* suma n vidas y devuelve las que se ganaron de verdad (0 si se reemplazan) */
  function gainLife(P, n) {
    if (!P || !(n > 0)) return 0;
    n = replaceGain(P, n);
    const src = taintedRemedyOf(P);
    if (src) return taintedLoss(P, n, false, src);
    P.life += n;
    return n;
  }
  /* la vida ya la había sumado el motor: se recompone si hay reemplazo */
  function settleGain(P, gained) {
    if (!P || !(gained > 0)) return 0;
    const want = replaceGain(P, gained);
    if (want > gained) { P.life += want - gained; gained = want; }
    const src = taintedRemedyOf(P);
    if (src) return taintedLoss(P, gained, true, src);
    return gained;
  }

  /* ---------- Mentor of the Meek ----------
     «Whenever another creature you control with power N or less enters, you may
     pay {M}. If you do, draw a card.» El motor solo dispara la variante «enters
     the battlefield under your control» y no cobra el pago opcional; esta
     versión se queda con la redacción nueva («enters, you may pay …») y paga de
     verdad antes de robar. */
  function mentorEtb(P, perm) {
    if (!P || !perm || !isCrea(perm)) return;
    const pw = typeof pOf === 'function' ? pOf(perm) : (perm.pow || 0);
    (P.bf || []).forEach(src => {
      if (!src || src === perm || !src.card) return;
      const o = low(enText(src.card));
      if (/enters the battlefield/.test(o)) return;   /* esa variante la dispara el motor */
      const m = o.match(/whenever another creature you control with power (\d+) or less enters[^.]*you may pay (\{[^}]+\})\. if you do, draw (a|one|two|\d+) cards?/);
      if (!m) return;
      if (pw > +m[1]) return;
      let cost = null;
      try { cost = costOf({ mana: m[2] }); } catch (e) { return; }
      try { if (typeof canPay !== 'function' || !canPay(P, cost, 0)) return; } catch (e) { return; }
      try { if (typeof payMana !== 'function' || !payMana(P, cost, 0)) return; } catch (e) { return; }
      const n = /^\d+$/.test(m[3]) ? +m[3] : ({ a: 1, one: 1, two: 2 }[m[3]] || 1);
      for (let i = 0; i < n; i++) { try { draw(P, 1); } catch (e) {} }
      try { log(`${cardNameOf(src.card)}: pays ${m[2]} and draws ${n} card${n === 1 ? '' : 's'}.`, who(P)); } catch (e) {}
    });
  }
  /* ---------- Wildborn Preserver ----------
     «Whenever another non-Human creature you control enters, you may pay {X}.
     When you do, put X +1/+1 counters on this creature.» */
  function wildbornEtb(P, perm) {
    if (!P || !perm || !isCrea(perm)) return;
    (P.bf || []).forEach(src => {
      if (!src || src === perm || !src.card) return;
      const o = low(enText(src.card));
      if (!/whenever another non-human creature you control enters/i.test(o)) return;
      const isHuman = /\bhuman\b/i.test(String((perm.card && perm.card.type) || ''));
      if (isHuman) return;
      let maxX = 0;
      try {
        for (let x = 8; x >= 1; x--) {
          if (typeof canPay === 'function' && canPay(P, { generic: x, colors: {} }, 0)) { maxX = x; break; }
        }
      } catch (e) { maxX = 0; }
      if (maxX <= 0) return;
      let X = maxX;
      if (P === G.you) {
        try {
          const ans = prompt('Wildborn Preserver: pay {X} (0-' + maxX + ') to put X +1/+1 counters?', String(maxX));
          if (ans === null) return;
          const n = parseInt(ans, 10);
          if (!isFinite(n) || n <= 0) return;
          X = Math.min(n, maxX);
        } catch (e) { return; }
      }
      try { if (typeof canPay === 'function' && !canPay(P, { generic: X, colors: {} }, 0)) return; } catch (e) { return; }
      try { if (typeof payMana === 'function') payMana(P, { generic: X, colors: {} }, 0); } catch (e) { return; }
      try { if (typeof addCtr === 'function') addCtr(src, X); } catch (e) { try { src.ctr = (src.ctr || 0) + X; } catch (e2) {} }
      try { log(`${cardNameOf(src.card)}: pays {${X}} and gets ${X} +1/+1 counter${X === 1 ? '' : 's'}.`, who(P)); } catch (e) {}
    });
  }

  /* ---------- Pelt Collector ----------
     «Whenever another creature you control enters or dies, if that creature's
     power is greater than this creature's, put a +1/+1 counter on this creature.» */
  function peltCollectorCheck(P, src, other) {
    if (!src || !other || !src.card || !other.card) return;
    if (src === other) return;
    const o = low(enText(src.card));
    if (!/whenever another creature you control enters or dies/i.test(o)) return;
    const otherPow = typeof pOf === 'function' ? pOf(other) : (other.pow || 0);
    const srcPow = typeof pOf === 'function' ? pOf(src) : (src.pow || 0);
    if (otherPow <= srcPow) return;
    try { if (typeof addCtr === 'function') addCtr(src, 1); else src.ctr = (src.ctr || 0) + 1; } catch (e) {}
    try { log(`${cardNameOf(src.card)}: +1/+1 counter.`, who(P)); } catch (e) {}
  }
  function peltCollectorEtb(P, perm) {
    if (!P || !perm || !isCrea(perm)) return;
    (P.bf || []).forEach(src => { peltCollectorCheck(P, src, perm); });
  }

  /* ---------- Sage of the Falls ----------
     «Whenever this creature or another non-Human creature you control enters,
     you may draw a card. If you do, discard a card.» */
  /* ---------- Bristlebane Battler ----------
     «Whenever another creature you control enters while this creature has a
     -1/-1 counter on it, remove a -1/-1 counter from this creature.» */
  function bristlebaneEtb(P, perm) {
    if (!P || !perm || !isCrea(perm)) return;
    (P.bf || []).forEach(src => {
      if (!src || src === perm || !src.card) return;
      const o = low(enText(src.card));
      if (!/whenever another creature you control enters while this creature has a -1\/-1 counter/i.test(o)) return;
      // check if src has a -1/-1 counter
      if (!(src.mctr && src.mctr > 0)) return;
      try { src.mctr = (src.mctr || 0) - 1; } catch (e) {}
      try { log(`${cardNameOf(src.card)}: removes a -1/-1 counter.`, who(P)); } catch (e) {}
    });
  }

  function sageEtb(P, perm) {
    if (!P || !perm || !isCrea(perm)) return;
    (P.bf || []).forEach(src => {
      if (!src || src === perm || !src.card) return;
      const o = low(enText(src.card));
      if (!/whenever this creature or another non-human creature you control enters/i.test(o)) return;
      const isHuman = /\bhuman\b/i.test(String((perm.card && perm.card.type) || ''));
      if (isHuman) return;
      let doDraw = false;
      if (P === G.you) {
        try { doDraw = confirm('Sage of the Falls: draw a card and discard a card?'); } catch (e) { doDraw = false; }
      } else {
        // AI: draw if hand not too full
        doDraw = (P.hand || []).length < 7;
      }
      if (!doDraw) return;
      try { if (typeof draw === 'function') draw(P, 1); } catch (e) {}
      try {
        // discard worst card
        if (P.hand && P.hand.length > 0) {
          let worstIdx = 0, worstScore = Infinity;
          P.hand.forEach((n, i) => {
            const c = (typeof cardOfSafe === 'function') ? cardOfSafe(n) : null;
            const sc = c ? (c.cmc || 0) : 0;
            if (sc < worstScore) { worstScore = sc; worstIdx = i; }
          });
          if (typeof discardOne === 'function') discardOne(P, worstIdx);
          else if (P.hand) P.hand.splice(worstIdx, 1);
        }
      } catch (e) {}
      try { log(`${cardNameOf(src.card)}: draws and discards.`, who(P)); } catch (e) {}
    });
  }

  if (typeof applyTrigger === 'function') {
    const mentorBase = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = mentorBase.apply(this, arguments);
      if (kind === 'etb') {
        try { mentorEtb(P, perm); } catch (e) {}
        try { wildbornEtb(P, perm); } catch (e) {}
        try { peltCollectorEtb(P, perm); } catch (e) {}
        try { sageEtb(P, perm); } catch (e) {}
        try { bristlebaneEtb(P, perm); } catch (e) {}
      }
      return r;
    };
  }

  /* Pelt Collector: muerte de otra criatura */
  if (typeof diesTrigger === 'function') {
    const diesBase = diesTrigger;
    diesTrigger = function (P, x) {
      const r = diesBase.apply(this, arguments);
      try {
        (P.bf || []).forEach(src => { peltCollectorCheck(P, src, x); });
      } catch (e) {}
      return r;
    };
  }

  /* mantenimiento: Fountain of Renewal gana vida al comienzo de tu mantenimiento. */
  if (typeof upkeepTriggers === 'function') {
    const upkeepBase = upkeepTriggers;
    upkeepTriggers = function (P) {
      const r = upkeepBase.apply(this, arguments);
      if (!P) return r;
      (P.bf || []).forEach(src => {
        if (!src || !src.card) return;
        if (/fountain of renewal/i.test(cardNameOf(src.card)) ||
            /at the beginning of (?:your|each) upkeep,? you gain 1 life/i.test(low(enText(src.card) || ''))) {
          if (gainLife(P, 1) > 0) {
            try { log(`${cardNameOf(src.card)}: you gain 1 life.`, who(P)); } catch (e) {}
            try { triggerLifeGain(P, 1); } catch (e) {}
          }
        }
      });
      try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
      try { if (typeof checkLife === 'function') checkLife(); } catch (e) {}
      return r;
    };
  }

  /* muertes globales: reaccionan aunque la criatura muerta pertenezca al rival.
     Cubre Blood Artist, Massacre Wurm y efectos equivalentes del mazo. */
  if (typeof killPermanent === 'function') {
    const killBase = killPermanent;
    killPermanent = function (P, perm) {
      const r = killBase.apply(this, arguments);
      if (!r || !perm) return r;
      [G.you, G.ai].filter(Boolean).forEach(Q => {
        (Q.bf || []).forEach(src => {
          if (!src || !src.card) return;
          const o = low(enText(src.card) || '').replace(/\n/g, ' ');
          if (/blood artist|whenever (?:blood artist or )?(?:a|another) creature dies/i.test(o)) {
            Q.life += 1;
            const foe = Q === G.you ? G.ai : G.you;
            if (foe) foe.life -= 1;
            try { log(`${cardNameOf(src.card)}: gain 1 life and an opponent loses 1 life.`, who(Q)); } catch (e) {}
            try { triggerLifeGain(Q, 1); } catch (e) {}
            try { checkLife(); } catch (e) {}
          }
          if (Q !== P && isCrea(perm) && Q.bf.includes(src) && /whenever a creature (?:an opponent controls|your opponents control) dies, put a \+1\/\+1 counter/i.test(o)) {
            addCtr(src, 1);
            try { log(`${cardNameOf(src.card)}: +1/+1 counter.`, who(Q)); } catch (e) {}
          } else if (/whenever a creature (?:an opponent controls|your opponents control) dies/i.test(o) && !/\+1\/\+1 counter/i.test(o)) {
            const foe = Q === G.you ? G.ai : G.you;
            if (foe && foe === P) foe.life -= 2;
            try { checkLife(); } catch (e) {}
          }
        });
      });
      try { if (typeof renderBoard === 'function') renderBoard(); } catch (e) {}
      return r;
    };
  }

  /* El lifelink de combate suma vida directamente en `resolveCombat`, sin pasar
     por applySpell: se mide allí para que Vito también disparare con daño con
     vínculo vital. */
  if (typeof resolveCombat === 'function') {
    const combatBase = resolveCombat;
    resolveCombat = function (atkP, defP) {
      const a0 = atkP ? (atkP.life || 0) : 0;
      const d0 = defP ? (defP.life || 0) : 0;
      const r = combatBase.apply(this, arguments);
      if (atkP && atkP._preventDamageNext) {
        atkP.life = Math.max(atkP.life, a0);
        atkP._preventDamageNext = false;
      }
      if (defP && defP._preventDamageNext) {
        defP.life = Math.max(defP.life, d0);
        defP._preventDamageNext = false;
      }
      try {
        const ga = atkP ? settleGain(atkP, atkP.life - a0) : 0;
        if (ga > 0) triggerLifeGain(atkP, ga);
        const gd = defP ? settleGain(defP, defP.life - d0) : 0;
        if (gd > 0) triggerLifeGain(defP, gd);
      } catch (e) {}
      return r;
    };
  }

  /* Flash: permite lanzar cartas con esa palabra clave fuera de la fase principal,
     incluyendo el combate y el turno del rival, cuando el motor ya tiene prioridad. */
  if (typeof handOk === 'function') {
    const flashHandBase = handOk;
    handOk = function (card) {
      if (card && /\bflash\b/i.test(String(enText(card)||''))) {
        /* `castable` vuelve a comprobar la fase (de ahí el false en combate): se
           mira solo el coste, que es lo que el destello relaja. */
        try {
          if (G.turn === 'you' && typeof costOf === 'function' && typeof canPay === 'function'
              && canPay(G.you, costOf(card), 0)) return true;
        } catch (e) {}
        return flashHandBase(card);
      }
      return flashHandBase(card);
    };
  }

  /* Equipar: vuelve a pedir objetivo humano y conserva el coste real. */
  if (typeof attachEquip === 'function') {
    const equipBase=attachEquip;
    attachEquip=function(P,perm,card){
      if(P===G.you){
        const pool=(P.bf||[]).filter(x=>isCrea(x)&&x!==perm);
        if(pool.length>1){
          const o=low(card&&enText(card));
          const m=o.match(/equip (?:\u2014|—|:)? ?((?:\{[^}]+\})+)/i);
          const cost=m?costOf({mana:m[1]}):{generic:0,colors:{}};
          if(!canPay(P,cost,0)){if(typeof toast==='function')toast(T('r.needMana',{c:cardNameOf(card)}));return false}
          picker(T('r.equip')||'Equipar',T('r.sacPickSub',{c:cardNameOf(card)}),
            pool.map(x=>({label:`${cardNameOf(x.card)} · ${pOf(x)}/${tOf(x)}`,tip:cardNameOf(x.card),img:(typeof cardImg==='function'?cardImg(x.card):'')})),
            i=>{payMana(P,cost,0);perm.equipTo=pool[i].id;log(T('rm.equipDone',{c:cardNameOf(card),t:cardNameOf(pool[i].card)})||cardNameOf(card)+' equipped '+cardNameOf(pool[i].card),'you');try{renderBoard()}catch(e){}});
          return true;
        }
      }
      return equipBase.apply(this,arguments);
    };
  }

  /* lifelink temporal de Vito: grantedKw() del tablero lo consulta aquí */
  if (typeof grantedKw === 'function') {
    const kwBase = grantedKw;
    grantedKw = function (x, k) {
      if (k === 'lifelink' && x && x._kwLifelinkTurn === G.turnNo) return true;
      return kwBase.apply(this, arguments);
    };
  }

  /* ---------- mecánicas `par`: lo que faltaba ---------- */

  /* «this creature» de una habilidad disparada = el permanente que la dispara. */
  let SELF_P = null;
  if (typeof bestTargets === 'function') {
    const btSelf = bestTargets;
    bestTargets = function (P, role) {
      if (role === 'self' && SELF_P) return [SELF_P];
      return btSelf.apply(this, arguments);
    };
  }
  if (typeof applySpell === 'function') {
    const selfSpell = applySpell;
    applySpell = function (P, card, srcName, quiet, self) {
      const prev = SELF_P;
      if (self) SELF_P = self;
      try { return selfSpell.apply(this, arguments); }
      finally { SELF_P = prev; }
    };
  }

  /* Phasing: los permanentes que salieron vuelven al empezar el turno de su dueño. */
  if (typeof untapAll === 'function') {
    const untapBaseRules = untapAll;
    untapAll = function (P) {
      try { phaseInAll(P); } catch (e) {}
      return untapBaseRules.apply(this, arguments);
    };
  }

  /* Histórico: artefacto, legendario o saga. */
  if (typeof castTriggers === 'function') {
    const castHist = castTriggers;
    castTriggers = function (P, card) {
      const r = castHist.apply(this, arguments);
      try {
        if (!P || !card) return r;
        const ty = String(card.type || ''), nm = String(card.name || '');
        if (!/artifact|legendary|saga/i.test(ty) && !/legendar/i.test(nm)) return r;
        window.__histDone = true;
        (P.bf || []).forEach(y => {
          if (!y || !y.card) return;
          const o = low(y.card.oracle);
          if (!/historic/.test(o)) return;
          String(o).replace(/\n/g, ' ').split(/\.\s+/)
            .filter(s => /whenever you cast a historic spell/i.test(s))
            .forEach(s => {
              const eff = s.replace(/^.*?whenever you cast a historic spell,?\s*/i, '').trim();
              if (!eff) return;
              try { applySpell(P, Object.assign({}, y.card, { oracle: eff, en: eff }), cardNameOf(y.card), true, y); } catch (e) {}
            });
        });
      } catch (e) {}
      return r;
    };
  }

  /* Dominio (fuerza = tipos de básica). `pwOf` es `const` y no se puede
     reasignar, pero su fórmula es `pow + a + bonusOf(x,'p')`: el bono es el punto
     correcto, y además vale para el combate y para la interfaz. */
  if (typeof bonusOf === 'function') {
    const bonusBase = bonusOf;
    bonusOf = function (x, kind) {
      try {
        if (kind === 'p' && x && x.card &&
            /power is equal to the number of basic land types among lands you control/i.test(low(x.card.oracle))) {
          const P = (typeof ownerOf === 'function') ? ownerOf(x) : null;
          const types = {};
          ((P && P.bf) || []).forEach(l => {
            const ty = String((l.card && l.card.type) || '');
            if (!/\bland\b/i.test(ty)) return;
            const after = ty.split(/[\u2014]/)[1] || '';
            after.split(/\s+/).forEach(k => {
              const w = k.toLowerCase();
              if (/^(plains|island|swamp|mountain|forest)$/.test(w)) types[w] = 1;
            });
          });
          const n = Object.keys(types).length;
          if (n) return n;
        }
      } catch (e) {}
      return bonusBase.apply(this, arguments);
    };
  }

  /* «create a Food token» y subestimación también en las habilidades disparadas
     (el motor no crea fichas de Comida y `upgradeToken` sí les da la habilidad
     una vez existen). */
  function undergrowthText(P, text) {
    if (!/undergrowth/i.test(String(text))) return text;
    const n = (P.gy || []).filter(nm => {
      const c = (typeof cardOfSafe === 'function') ? cardOfSafe(nm) : null;
      return c && c.creature;
    }).length;
    let out = text;
    if (/for each creature card in your graveyard/i.test(out)) {
      out = String(out)
        .replace(/deals? (\d+) damage/gi, (m, d) => 'deals ' + (+d * Math.max(1, n)) + ' damage')
        .replace(/for each creature card in your graveyard/gi, '');
    }
    /* «… where X is the number of creature cards in your graveyard» */
    if (/where x is the number of creature cards in your graveyard/i.test(out)) {
      out = String(out)
        .replace(/\+x\/\+x/gi, '+' + n + '/+' + n)
        .replace(/\+x\/\+0/gi, '+' + n + '/+0')
        .replace(/reveal the top x cards/gi, 'reveal the top ' + n + ' cards')
        .replace(/,?\s*where x is the number of creature cards in your graveyard/gi, '');
    }
    return out;
  }
  if (typeof applySpell === 'function') {
    const tokSpell = applySpell;
    applySpell = function (P, card, srcName, quiet, self) {
      let c2 = card;
      try {
        let o = String((c2 && (c2.oracle || c2.text)) || '');
        if (o) {
          let touched = false;
          /* investigate: crea una ficha de Pista (Clue). */
          const inv = o.match(/\binvestigate\b/gi);
          if (inv) {
            for (let i = 0; i < inv.length; i++) {
              try { spawnToken(P, { name: 'Clue', creature: false, cols: [], kw: [], pt: null }); } catch (e) {}
            }
            try { log('Clue token', who(P)); } catch (e) {}
            o = o.replace(/\binvestigate\b/gi, '');
            touched = true;
          }
          const mk = o.match(/create (a|an|one|two|three|four) (food|treasure|clue) tokens?/i);
          if (mk) {
            const n = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 }[mk[1].toLowerCase()] || 1;
            const kind = mk[2].charAt(0).toUpperCase() + mk[2].slice(1).toLowerCase();
            for (let i = 0; i < n; i++) {
              try {
                spawnToken(P, { name: kind, creature: false, cols: [], kw: [], pt: null });
              } catch (e) {}
            }
            try { log(kind + ' token', who(P)); } catch (e) {}
            o = o.replace(/create (?:a|an|one|two|three|four) (?:food|treasure|clue) tokens?[^.]*\.?/i, '');
            touched = true;
          }
          /* «this creature gains <keyword> until end of turn» (alianza): la
             palabra clave va al permanente que dispara. */
          const gk = /this creature gains ([a-z]+) until end of turn/i.exec(o);
          if (gk && self) {
            const w = gk[1].toLowerCase();
            self.tempKw = (self.tempKw || []).concat([w]);
            /* `hasKw` lee `card.kw`: se apunta también ahí (la carta del
               permanente no se comparte entre copias en mesa). */
            if (self.card) self.card.kw = (self.card.kw || []).concat([w]);
            o = o.replace(/this creature gains [a-z]+ until end of turn[^.]*\.?/i, '');
            touched = true;
          }
          const o2 = undergrowthText(P, o);
          if (o2 !== o) { o = o2; touched = true; }
          if (touched) c2 = Object.assign({}, c2, { oracle: o });
        }
      } catch (e) { c2 = card; }
      return tokSpell.call(this, P, c2, srcName, quiet, self);
    };
  }

  /* Batallón: `attackTriggers` no es global; el motor sí llama a `applyTrigger`
     con tipo 'attack' por cada atacante, así que ahí se comprueba la condición
     («this creature and at least two other creatures attack»). */
  if (typeof applyTrigger === 'function') {
    const trigBat = applyTrigger;
    applyTrigger = function (P, perm, kind) {
      const r = trigBat.apply(this, arguments);
      try {
        if (P && perm && kind === 'attack') {
          const attackers = (P.bf || []).filter(x => x && x.card && x.card.creature && x.tapped).length;
          if (attackers >= 3) {
            (P.bf || []).forEach(src => {
              if (!src || !src.card) return;
              const o = low(src.card.oracle);
              if (!/battalion/.test(o)) return;
              String(o).replace(/\n/g, ' ').split(/\.\s+/)
                .filter(s => /battalion/i.test(s))
                .forEach(s => {
                  const eff = s.replace(/^battalion\s*[\u2014:-]?\s*/i, '')
                    .replace(/^whenever [^,]+,\s*/i, '');
                  if (!eff) return;
                  try { applySpell(P, Object.assign({}, src.card, { oracle: eff }), (src.card && src.card.name) || '', true, src); } catch (e) {}
                });
            });
          }
        }
      } catch (e) {}
      return r;
    };
  }

  /* Histórico: `castTriggers` tampoco es global; se dispara al lanzar desde la
     mano (artefacto, legendario o saga), que es el camino real de la mesa. */
  if (typeof playFromHand === 'function') {
    const playHist = playFromHand;
    playFromHand = function (P, idx, quiet) {
      let nm = null, hist = false;
      try {
        nm = P && P.hand && P.hand[idx];
        const card = nm && typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null;
        hist = !!card && (/artifact|legendary|saga/i.test(String(card.type || '')) || /legendar/i.test(String(card.name || '')));
      } catch (e) {}
      window.__histDone = false;
      const r = playHist.apply(this, arguments);
      try {
        if (hist && !window.__histDone && P && nm && (P.hand || []).indexOf(nm) < 0) {
          (P.bf || []).forEach(y => {
            if (!y || !y.card || !/historic/.test(low(y.card.oracle))) return;
            String(low(y.card.oracle)).replace(/\n/g, ' ').split(/\.\s+/)
              .filter(s => /whenever you cast a historic spell/i.test(s))
              .forEach(s => {
                const eff = s.replace(/^.*?whenever you cast a historic spell,?\s*/i, '').trim();
                if (!eff) return;
                try { applySpell(P, Object.assign({}, y.card, { oracle: eff, en: eff }), (y.card && y.card.name) || '', true, y); } catch (e) {}
              });
          });
        }
      } catch (e) {}
      return r;
    };
  }

  /* Batallón: `attackTriggers` es local; `resolveCombat` sí es global y es donde
     el motor lanza los disparos de ataque, así que ahí se comprueba la condición
     («this creature and at least two other creatures attack»). */
  if (typeof resolveCombat === 'function') {
    const combatBat = resolveCombat;
    resolveCombat = function (atkP, defP, attackers, blocks) {
      try {
        if (atkP && attackers && attackers.length >= 3) {
          (atkP.bf || []).forEach(src => {
            if (!src || !src.card) return;
            const o = low(src.card.oracle);
            if (!/battalion/.test(o)) return;
            String(o).replace(/\n/g, ' ').split(/\.\s+/)
              .filter(s => /battalion/i.test(s))
              .forEach(s => {
                const eff = s.replace(/^battalion\s*[\u2014:-]?\s*/i, '')
                  .replace(/^whenever [^,]+,\s*/i, '');
                if (!eff) return;
                try { applySpell(atkP, Object.assign({}, src.card, { oracle: eff }), (src.card && src.card.name) || '', true, src); } catch (e) {}
              });
          });
        }
      } catch (e) {}
      return combatBat.apply(this, arguments);
    };
  }

  /* ============================================================
     5 · protección contra daño, prevención, modos y copias
     ============================================================
     Referencias de Forge (forge/ ya descargado), una por bloque:
       · keyword/Protection.java              DEBT (D daño, E encantar/equipar,
                                              B bloquear, T objetivo)
       · effects/DamageDealEffect.java        daño de hechizo o habilidad
       · replacement/ReplaceDamage.java       prevención de daño (escudos)
       · effects/CharmEffect.java             «Choose one — • …»
       · effects/CopySpellAbilityEffect.java  copiar un hechizo
       · effects/CopyPermanentEffect.java     ficha copia de un permanente
     Todo envuelve el motor existente: no cambia ids, ni pintado, ni turnos.
     ============================================================ */

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N && I18N.es) {
      Object.assign(I18N.es, {
        'r.protDmg': 'Protección: {c} no daña a {t}.',
        'r.protBlock': 'Protección: {t} no bloquea a {c}.',
        'r.protTag': 'Protección: {t} no puede ser objetivo de {c}.',
        'r.prevent': 'Daño prevenido.',
        'r.preventN': 'Se previenen {n} de daño.',
        'r.modeHd': 'Elige un modo',
        'r.modeSub': 'Modos de {c}.',
        'r.copySpell': '{c} copia {t}.',
        'r.copyToken': '{n} ficha(s) copia de {t}.',
        'r.copyNone': 'No hay hechizo que copiar.'
      });
      Object.assign(I18N.en, {
        'r.protDmg': 'Protection: {c} deals no damage to {t}.',
        'r.protBlock': 'Protection: {t} cannot block {c}.',
        'r.protTag': 'Protection: {t} cannot be targeted by {c}.',
        'r.prevent': 'Damage prevented.',
        'r.preventN': '{n} damage prevented.',
        'r.modeHd': 'Choose a mode',
        'r.modeSub': 'Modes of {c}.',
        'r.copySpell': '{c} copies {t}.',
        'r.copyToken': '{n} token copy of {t}.',
        'r.copyNone': 'No spell to copy.'
      });
      Object.assign(I18N.fr, {
        'r.protDmg': 'Protection : {c} n’inflige pas de blessures à {t}.',
        'r.protBlock': 'Protection : {t} ne bloque pas {c}.',
        'r.protTag': 'Protection : {t} ne peut pas être ciblé par {c}.',
        'r.prevent': 'Blessures prévenues.',
        'r.preventN': '{n} blessures prévenues.',
        'r.modeHd': 'Choisissez un mode',
        'r.modeSub': 'Modes de {c}.',
        'r.copySpell': '{c} copie {t}.',
        'r.copyToken': '{n} jeton(s) copie de {t}.',
        'r.copyNone': 'Aucun sort à copier.'
      });
    }
  } catch (e) {}

  /* ---------- protección (DEBT) ---------- */
  const COLOR_OF = { white: 'w', blue: 'u', black: 'b', red: 'r', green: 'g' };

  /* Una carta puede tener varias cualidades: «protection from black and from red». */
  function protQualities(card) {
    const o = low(enText(card));
    if (!o || o.indexOf('protection from') < 0) return [];
    const out = [];
    const re = /protection from ([a-z][a-z ,'-]*?)(?=[.;\n]|$)/g;
    let m;
    while ((m = re.exec(o))) {
      String(m[1]).split(/,? and (?:from )?/).forEach(q => {
        q = low(q).replace(/^from /, '').trim();
        if (q && out.indexOf(q) < 0) out.push(q);
      });
    }
    return out;
  }

  function srcHasQuality(srcCard, q) {
    if (!srcCard) return false;
    const s = low(q).replace(/s$/, '');
    const ci = (srcCard.ci || []).map(x => low(x)).join('');
    const cols = (srcCard.colors || []).map(x => low(x));
    if (COLOR_OF[s]) return ci.indexOf(COLOR_OF[s]) >= 0 || cols.indexOf(s) >= 0;
    if (s === 'multicolored') return cols.length > 1;
    if (s === 'colorless') return cols.length === 0;
    if (s === 'everything') return true;
    const ty = low(srcCard.type);
    if (s === 'artifact' || s === 'creature' || s === 'enchantment' || s === 'instant' ||
        s === 'sorcery' || s === 'planeswalker' || s === 'land') return ty.indexOf(s) >= 0;
    if (s === 'permanent') return ty.indexOf('instant') < 0 && ty.indexOf('sorcery') < 0;
    /* tipo de criatura («from zombies») o nombre propio */
    return ty.indexOf(s) >= 0 || low(srcCard.name).indexOf(s) >= 0;
  }

  function protectedFrom(perm, srcCard) {
    if (!perm || !perm.card || !srcCard) return false;
    const qs = protQualities(perm.card);
    for (let i = 0; i < qs.length; i++) if (srcHasQuality(srcCard, qs[i])) return true;
    return false;
  }

  /* ---------- escudos de prevención ---------- */
  /* Todos los escudos del corpus duran «this turn»: se tiran al cambiar de turno. */
  function shields() {
    const turn = (G.turnNo == null ? -1 : G.turnNo);
    if (!G._preventShields || G._preventTurn !== turn) {
      G._preventShields = [];
      G._preventTurn = turn;
    }
    return G._preventShields;
  }

  function addShield(target, amount, scope, keep) {
    shields().push({ target, amount: amount, scope: scope || 'all', keep: keep || 0 });
  }

  /* Devuelve cuánto daño de `n` absorben los escudos de `target`. */
  function consumeShield(target, n, kind) {
    if (!n || n <= 0) return 0;
    let left = n, prevented = 0;
    const k = kind || 'all';
    shields().forEach(s => {
      if (left <= 0 || !s || s.target !== target) return;
      if (s.scope !== 'all' && s.scope !== k) return;
      const pass = s.keep ? Math.min(left, s.keep) : 0;   /* «prevent all but 1» */
      const take = Math.min(left - pass, s.amount);
      if (take > 0) { prevented += take; s.amount -= take; left -= take; }
      if (s.amount <= 0) s.dead = true;
    });
    G._preventShields = shields().filter(s => !s.dead);
    return prevented;
  }

  /* Embudo único de daño (Forge: ReplaceDamage delante de DamageDeal). */
  function dealDamage(P, target, n, srcCard, srcName, kind) {
    if (!target || !n || n <= 0) return 0;
    const toPlayer = !!(target.bf);
    if (!toPlayer && protectedFrom(target, srcCard)) {
      log(T('r.protDmg', { c: srcName || cardNameOf(srcCard), t: cardNameOf(target.card) }), who(P));
      return 0;
    }
    /* efectos de reemplazo de mesa (CR 614), en `js/rules_replace.js`.
       Un fallo de la capa no puede romper el daño: se tira del valor de antes. */
    try {
      if (typeof window !== 'undefined' && window.REPLACE && typeof window.REPLACE.damage === 'function') {
        const rep = window.REPLACE.damage(P, target, n, srcCard, srcName, kind);
        if (typeof rep === 'number' && isFinite(rep) && rep >= 0) {
          if (!(rep > 0)) return 0;
          n = rep;
        }
      }
    } catch (e) {}
    const prev = consumeShield(target, n, kind);
    if (prev > 0) log(T('r.preventN', { n: prev }), who(P));
    const d = n - prev;
    if (d <= 0) return 0;
    if (toPlayer) { target.life -= d; try { checkLife(); } catch (e) {} }
    else { target.dmg += d; try { checkDeaths(); } catch (e) {} }
    return d;
  }

  /* «Deals N damage to …» (Forge: DamageDealEffect). Se resuelve aquí para que la
     protección y los escudos se consulten antes de tocar `dmg` o la vida. Dos formas:

     1. La del motor (`applySpell`, rama `multi`): «deals A damage to any target and B
        damage to each of up to K other targets». Se reparte igual que él (`pool[0]`
        o la cara, después `pool.slice(1, 1+K)`), pero cada golpe por `dealDamage`, así
        que la protección y los escudos valen también para el segundo.
     2. Cualquier otra: la carta se parte **frase a frase** y cada «deals N damage to
        X» se resuelve con `clauseTargets()`, que copia las expresiones del motor
        (`toPlayer`, `toAny`, `thOf`) para no apuntar a otro sitio que él.

     Si aparece una frase de daño que no sabemos partir, se devuelve el oracle intacto
     y decide el motor entero: nunca medio reparto. */
  function handleSpellDamage(P, oracle, card, srcName) {
    if (typeof bestTargets !== 'function') return oracle;
    const label = srcName || cardNameOf(card);
    const foe = others(P);
    const plan = [];
    let text = oracle;
    /* 1 · la forma «multi» del motor, con su mismo reparto */
    const multi = /deals? (\d+) damage to any target and (\d+) damage to each of up to (one|two|three) other targets?/.exec(low(text));
    if (multi) {
      const extra = { one: 1, two: 2, three: 3 }[multi[3]] || 1;
      const pool = bestTargets(P, 'foe');
      plan.push({ n: +multi[1], targets: [pool[0] || foe] });
      if (pool.length > 1) plan.push({ n: +multi[2], targets: pool.slice(1, 1 + extra) });
      text = stripClause(text, /deals? \d+ damage to any target and \d+ damage to each of up to (?:one|two|three) other targets?\.?/i);
    }
    /* 2 · el resto, una frase de daño cada vez. Una sola expresión localiza y
       recorta, así que la frase clasificada y la recortada son siempre la misma. */
    const DMG = /deals? (\d+) damage to ([^.;]+)/i;
    for (let m = DMG.exec(text); m; m = DMG.exec(text)) {
      const clause = m[2].trim();
      /* dos daños dentro de la misma frase: que la parta el motor */
      if (/\d+ damage/.test(clause)) return oracle;
      plan.push({ n: +m[1], targets: clauseTargets(P, +m[1], clause, foe) });
      text = stripClause(text, DMG);
    }
    if (!plan.length) return oracle;
    if (/\d+ damage/.test(low(text))) return oracle;   /* queda daño sin partir */
    plan.forEach(seg => spreadDamage(P, seg.n, seg.targets, card, label));
    return text;
  }

  /* Reparte n de daño de la capa a cada objetivo por el embudo: protección →
     escudos → `dmg`/vida (y `checkLife`/`checkDeaths` dentro de `dealDamage`). */
  function spreadDamage(P, n, targets, card, label) {
    (targets || []).forEach(tg => {
      if (!tg) return;
      const able = dealDamage(P, tg, n, card, label, 'spell');
      if (able > 0) log(T('game.dmgTo', { c: label, n: able, t: tg.bf ? tg.name : cardNameOf(tg.card) }), who(P));
    });
  }

  /* Objetivos de UNA frase de daño. El caso de un solo objetivo usa las cuentas del
     motor (`applySpell`, rama `else if(dmg)`): `toPlayer`, `toAny` y `thOf`. */
  function clauseTargets(P, n, clause, foe) {
    const to = clause.replace(/^\s*to\s+/, '').trim();
    /* desvío declarado: el motor golpea a UNA criatura rival con «to each …»; la capa
       sí reparte a todas (sweep, más cerca de lo que dice la carta). */
    if (/^each creature you control/.test(to)) return (P.bf || []).filter(isCrea);
    if (/^each creature (?:you don't control|an? opponents? controls?|your opponents control)/.test(to))
      return (foe.bf || []).filter(isCrea);
    if (/^each creature/.test(to)) return (G.you.bf || []).concat(G.ai.bf || []).filter(isCrea);
    if (/^each opponent/.test(to)) return [foe];
    if (/^each player/.test(to)) return [G.you, G.ai].filter(Boolean);
    /* desvío declarado: «to you» y «to a creature you control» (Rile) van a lo tuyo,
       donde el motor se llevaría por delante una criatura rival. */
    if (/^you control/.test(to)) return bestTargets(P, 'self').slice(0, 1);
    if (/^you\b/.test(to)) return [P];
    if (/controller|that player/.test(to)) return [foe];
    const tg = G._manualTarget || bestTargets(P, 'foe')[0];
    const face = /target player|target opponent|the player or planeswalker/.test(to) ||
      !tg || (/any target|target creature or player/.test(to) && n < tOf(tg));
    return [face ? foe : tg];
  }

  /* ---------- prevención de daño (Forge: ReplaceDamage) ---------- */
  function applyPrevention(oracle, P, card) {
    const o = low(oracle);
    const pickTg = () => {
      if (G._manualTarget) return G._manualTarget;
      const mine = (P.bf || []).filter(isCrea).sort((a, b) => pOf(a) - pOf(b));
      return mine[0] || null;
    };
    if (/prevent all (?:combat )?damage that would be dealt to you/.test(o)) { addShield(P, 999, 'all'); return true; }
    if (/prevent all combat damage that would be dealt this turn/.test(o)) {
      [G.you, G.ai].filter(Boolean).forEach(q => addShield(q, 999, 'combat'));
      return true;
    }
    const m = /prevent the next (\d+) damage that would be dealt to (target creature|any target|target permanent|you)/.exec(o);
    if (m) {
      const tg = m[2] === 'you' ? P : pickTg();
      if (tg) { addShield(tg, +m[1], 'all'); return true; }
    }
    if (/prevent all damage that would be dealt to (?:target creature|target permanent)/.test(o)) {
      const tg = pickTg();
      if (tg) { addShield(tg, 999, 'all'); return true; }
    }
    const keep = /prevent all but (\d+) of that damage/.exec(o);
    if (keep) { addShield(P, 999, 'all', +keep[1]); return true; }
    return false;
  }

  /* ---------- modos «Choose one — • …» (Forge: CharmEffect) ---------- */
  function modesOf(oracle) {
    const m = /choose (one|two|three|one or both)(?: of any combination)?\s*[—–\-:]/i.exec(oracle);
    if (!m) return null;
    const cut = m.index + m[0].length;
    const parts = String(oracle.slice(cut)).split(/[\u2022•]/).map(s => s.trim()).filter(Boolean);
    if (parts.length < 2) return null;
    const w = low(m[1]);
    const n = w === 'two' ? 2 : w === 'three' ? 3 : 1;
    return { n: Math.min(n, parts.length), modes: parts, before: oracle.slice(0, m.index) };
  }

  /* ---------- copias ---------- */
  function copyPerm(P, src) {
    const c = Object.assign({}, src.card, { token: true });
    let id;
    try { id = ++gid; } catch (e) { id = (Date.now() % 1000000) + Math.floor(Math.random() * 1000); }
    const perm = {
      id: id, name: src.name, card: c, tapped: false, dmg: 0, token: true,
      summoning: (c.kw || []).indexOf('haste') < 0,
      pow: src.pow, tou: src.tou, a: src.a || 0, b: src.b || 0, attached: null
    };
    P.bf.push(perm);
    return perm;
  }

  /* Copia de hechizo y copia de permanente en el mismo manejador:
     «copy target spell» y «create a token that's a copy of …». */
  function handleCopy(P, oracle, card, srcName, quiet, reapply) {
    const o = low(oracle);
    if (o.indexOf('copy') < 0) return oracle;
    const restSpell = stripClause(oracle, /copy target [^.]*spell[^.]*\.?/i);
    if (restSpell !== oracle) {
      const last = G._lastSpell;
      if (last && last.card) {
        log(T('r.copySpell', { c: srcName || cardNameOf(card), t: cardNameOf(last.card) }), who(P));
        try {
          if (typeof reapply === 'function') reapply.call(this, P, Object.assign({}, last.card), (srcName || '') + ' (copia)', quiet);
        } catch (e) {}
      } else log(T('r.copyNone'), who(P));
      return restSpell;
    }
    const m = /create (?:a|one|two|three|\d+) tokens? that(?:'s| is| are) (?:a )?cop(?:y|ies) of ([^.,;]+)/.exec(o);
    if (m) {
      const desc = m[1];
      const many = /\btwo\b|\b2\b/.test(m[0]) ? 2 : 1;
      let src = G._manualTarget || null;
      if (!src && /you control/.test(desc) && typeof bestTargets === 'function') src = bestTargets(P, 'self')[0];
      if (!src && typeof bestTargets === 'function') src = bestTargets(P, 'foe')[0];
      let made = 0;
      for (let i = 0; i < many && src; i++) { copyPerm(P, src); made++; }
      if (made) log(T('r.copyToken', { n: made, t: src ? cardNameOf(src.card) : '' }), who(P));
      return stripClause(oracle, /create (?:a|one|two|three|\d+) tokens? that(?:'s| is| are) (?:a )?cop(?:y|ies) of [^.]*\.?/i);
    }
    return oracle;
  }

  /* ---------- combate: protección (B y D) y escudos ---------- */
  const combatRulesBase = (typeof resolveCombat === 'function') ? resolveCombat : null;
  if (combatRulesBase) {
    resolveCombat = function rulesCombat(atkP, defP, attackers, blocks) {
      const list = (attackers || []).filter(Boolean);
      const anyProt = list.some(a => protQualities(a.card).length) ||
        (defP && (defP.bf || []).some(x => protQualities(x.card).length));
      if (!anyProt && !shields().length) return combatRulesBase.apply(this, arguments);
      const origA = [];                       /* potencias tocadas, para restaurar */
      const down = (x, n) => {
        const b = x.a || 0;
        if (!origA.some(u => u.x === x)) origA.push({ x: x, a: b });
        x.a = b - Math.min(pwOf(x), n);
      };
      const map = Object.assign({}, blocks || {});
      try {
        list.forEach(a => {
          const ids = [].concat(map[a.id] == null ? [] : map[a.id]);
          if (!ids.length) return;
          const bs = ids.map(id => (defP.bf || []).find(x => x.id === id)).filter(Boolean);
          const legal = bs.filter(b => !protectedFrom(a, b.card));
          if (legal.length !== bs.length) {
            const bad = bs.filter(b => legal.indexOf(b) < 0)[0];
            if (bad) log(T('r.protBlock', { c: cardNameOf(a.card), t: cardNameOf(bad.card) }), who(atkP));
            if (legal.length) map[a.id] = legal.length === 1 ? legal[0].id : legal.map(b => b.id);
            else delete map[a.id];
          }
          if (!legal.length) return;
          /* el daño del bloqueador a una criatura protegida de él no llega */
          if (legal.every(b => protectedFrom(b, a.card))) down(a, pwOf(a));
          else legal.forEach(b => { if (protectedFrom(b, a.card)) down(b, pwOf(b)); });
          /* escudos «prevent the next N damage» sobre los bloqueadores */
          legal.forEach(b => {
            if (protectedFrom(b, a.card)) return;
            const prev = consumeShield(b, pwOf(a), 'combat');
            if (prev > 0) down(a, prev);
          });
        });
        /* «prevent all damage» sobre un jugador: se le devuelve la vida perdida */
        const before = defP ? defP.life : null;
        const shielded = shields().some(s => s.target === defP && s.amount >= 999 && (s.scope === 'all' || s.scope === 'combat'));
        const out = combatRulesBase.call(this, atkP, defP, list, map);
        if (shielded && defP && before != null && defP.life < before) {
          defP.life = before;
          log(T('r.prevent'), who(atkP));
          try { checkLife(); } catch (e) {}
        }
        return out;
      } finally {
        origA.forEach(u => { try { u.x.a = u.a; } catch (e) {} });
      }
    };
  }

  /* ============================================================
     10 · RESTRICCIONES ESTÁTICAS DE LANZAMIENTO Y DE DERROTA
     ============================================================
     Referencias de Forge:
       · staticability/StaticAbilityCantCast.java   «can't cast»: Rule of Law,
         Nullhide Ferox, Nikya, Lavinia y Yuriko, más las condiciones del
         propio hechizo (Illusory Angel, Proft).
       · staticability/StaticAbilityCantLose.java   «you can't lose the game» /
         «your opponents can't win the game»: Herald of Eternal Dawn y Lich's
         Mastery. La partida no termina y la vida se queda como está.
     La comprobación va ANTES de pagar maná (es el envoltorio exterior de
     `playFromHand`), así que una carta rechazada no cuesta nada ni sale de la
     mano. El contador de hechizos del turno lo lleva la capa (el motor no lo
     tiene) y se reinicia solo al cambiar `G.turnNo`.
     Fuera de alcance por ahora: Alhammarret (exige el nombre elegido al
     entrar), Grafdigger's Cage (el motor no lanza desde cementerio ni
     biblioteca) y Single Combat (prohibición temporal de un hechizo).
     ============================================================ */

  /* ---------- textos ---------- */
  try {
    if (typeof I18N === 'object' && I18N && I18N.es) {
      Object.assign(I18N.es, {
        'r.cantCast': '{c} no se puede lanzar ahora: {why}.',
        'r.whyRule': 'solo un hechizo por turno',
        'r.whyNonCrea': 'no puedes lanzar hechizos que no sean criatura',
        'r.whyCrea': 'no puedes lanzar hechizos de criatura',
        'r.whyLands': 'su valor de maná supera tus tierras',
        'r.whyCombat': 'no se lanzan hechizos durante el combate',
        'r.whySelf': 'antes tienes que lanzar otro hechizo este turno',
        'r.whyGy': 'faltan cartas en tu cementerio',
        'r.cantLose': '{p} no puede perder la partida ({c}).'
      });
      Object.assign(I18N.en, {
        'r.cantCast': '{c} cannot be cast right now: {why}.',
        'r.whyRule': 'only one spell per turn',
        'r.whyNonCrea': 'you cannot cast noncreature spells',
        'r.whyCrea': 'you cannot cast creature spells',
        'r.whyLands': 'its mana value is greater than your lands',
        'r.whyCombat': 'spells cannot be cast during combat',
        'r.whySelf': 'another spell must be cast this turn first',
        'r.whyGy': 'not enough cards in your graveyard',
        'r.cantLose': '{p} cannot lose the game ({c}).'
      });
      Object.assign(I18N.fr, {
        'r.cantCast': '{c} ne peut pas être lancé maintenant : {why}.',
        'r.whyRule': 'un seul sort par tour',
        'r.whyNonCrea': 'vous ne pouvez pas lancer de sorts non-créature',
        'r.whyCrea': 'vous ne pouvez pas lancer de sorts de créature',
        'r.whyLands': 'sa valeur de mana dépasse vos terrains',
        'r.whyCombat': 'aucun sort pendant le combat',
        'r.whySelf': 'il faut lancer un autre sort ce tour-ci avant',
        'r.whyGy': 'pas assez de cartes dans votre cimetière',
        'r.cantLose': '{p} ne peut pas perdre la partie ({c}).'
      });
    }
  } catch (e) {}

  /* ---------- contador de hechizos del turno ---------- */
  const CASTS = new Map();
  const spellsThisTurn = P => {
    const e = P && CASTS.get(P);
    return e && e.turn === G.turnNo ? e.n : 0;
  };
  const noteSpell = P => { if (P) CASTS.set(P, { turn: G.turnNo, n: spellsThisTurn(P) + 1 }); };

  const isCreaCard = c => !!(c && !c.land && (c.creature || /creature/i.test(String(c.type || ''))));
  const WORD_N = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const permTexts = () => {
    const out = [];
    [G.you, G.ai].forEach(Q => {
      if (!Q) return;
      (Q.bf || []).forEach(x => { if (x && x.card) out.push({ t: low(enText(x.card)), ctrl: Q }); });
    });
    return out;
  };

  /* Por qué no puede lanzarse `card`: null = se puede, si no la clave del motivo. */
  function castRefusal(P, card) {
    if (!P || !card || card.land) return null;
    const o = low(enText(card));
    const crea = isCreaCard(card);
    const lands = (P.bf || []).filter(x => x && x.card && x.card.land).length;
    const n = spellsThisTurn(P);
    const combat = /combat/i.test(String(G.phase || ''));
    let why = null;
    permTexts().forEach(s => {
      if (why || !s.t) return;
      const mine = s.ctrl === P;
      if (/can.t cast more than one spell each turn/.test(s.t)) {
        /* «each player» vale para los dos; «your opponents» solo para el rival
           de quien lo controla; «you can't» solo para quien lo controla */
        const each = /each player/.test(s.t), opp = /opponents?/.test(s.t);
        if ((each || (opp ? !mine : mine)) && n >= 1) why = 'r.whyRule';
        return;
      }
      if (/you can.t cast (?:noncreature|creature) spells/.test(s.t)) {
        const nonCrea = /noncreature spells/.test(s.t);
        if (mine && (nonCrea ? !crea : crea)) why = nonCrea ? 'r.whyNonCrea' : 'r.whyCrea';
        return;
      }
      if (/each opponent can.t cast noncreature spells with mana value greater than the number of lands that player controls/.test(s.t)
        && !mine && !crea && (card.cmc || 0) > lands) { why = 'r.whyLands'; return; }
      if (/during combat, players can.t cast spells/.test(s.t) && combat) why = 'r.whyCombat';
    });
    if (!why && /cast this spell only if you.ve cast another spell this turn/.test(o) && n < 1) why = 'r.whySelf';
    if (!why) {
      const m = o.match(/you can.t cast this spell unless there are ([a-z0-9]+) or more cards in your graveyard/);
      if (m && (P.gy || []).length < (WORD_N[m[1]] || (+m[1] || 0))) why = 'r.whyGy';
    }
    return why;
  }

  /* ---------- lanzar: se mira antes de pagar ---------- */
  if (typeof playFromHand === 'function') {
    const playRestrict = playFromHand;
    playFromHand = function (P, idx, asCommander) {
      let card = null;
      try {
        const nm = asCommander ? (P && P.cmd && P.cmd.name) : (P && P.hand && idx >= 0 ? P.hand[idx] : null);
        card = nm && typeof cardOfSafe === 'function' ? cardOfSafe(nm) : null;
      } catch (e) { card = null; }
      let why = null;
      try { why = card ? castRefusal(P, card) : null; } catch (e) { why = null; }
      if (why) {
        const msg = T('r.cantCast', { c: cardNameOf(card), why: T(why) });
        if (P === G.you && typeof toast === 'function') toast(msg);
        log(msg, who(P));
        return false;
      }
      /* el hechizo cuenta si la carta sale de la mano; se miran las copias de
         ese nombre, no el largo de la mano (un robo de ETB lo compensa) */
      const nm0 = asCommander ? null : (P && P.hand && idx >= 0 ? P.hand[idx] : null);
      const copies = () => (nm0 != null && P && P.hand ? P.hand.filter(x => x === nm0).length : 0);
      const c0 = copies();
      const r = playRestrict.apply(this, arguments);
      try {
        if (r && !(card && card.land) && (asCommander || copies() < c0)) noteSpell(P);
      } catch (e) {}
      return r;
    };
  }

  /* ---------- no perder la partida ---------- */
  const loseSaid = new Set();
  function cannotLose(P) {
    if (!P) return false;
    const foe = P === G.you ? G.ai : G.you;
    const has = (Q, rx) => !!Q && (Q.bf || []).some(x => x && x.card && rx.test(low(enText(x.card))));
    return has(P, /you can.t lose the game/) || has(foe, /opponents can.t win the game/);
  }
  if (typeof endGame === 'function') {
    const endBase = endGame;
    endGame = function (winner) {
      try {
        const loser = winner === 'you' ? G.ai : (winner === 'ai' ? G.you : null);
        if (loser && !G.over && cannotLose(loser)) {
          let src = null;
          [loser, loser === G.you ? G.ai : G.you].forEach(Q => {
            (Q && Q.bf || []).forEach(x => {
              if (!src && x && x.card && /you can.t lose the game|opponents can.t win the game/.test(low(enText(x.card)))) src = x;
            });
          });
          const key = who(loser) + ':' + G.turnNo;
          if (!loseSaid.has(key)) {
            loseSaid.add(key);
            log(T('r.cantLose', { p: loser.name || who(loser), c: src ? cardNameOf(src.card) : '' }), who(loser));
          }
          return;
        }
      } catch (e) {}
      return endBase.apply(this, arguments);
    };
  }

  /* ---------- el clic de la mano ----------
     `adv-rules-2` ata las cartas de la mano a `castFromHand` (su función
     interna), que llama al `playFromHand` anterior a esta capa: ese camino se
     salta el envoltorio de arriba, así que la restricción se mira también
     aquí. Sin tocar el modo/X: si se puede lanzar, manda el manejador de
     siempre; solo se corta lo que la regla prohíbe. */
  if (typeof bindBoardEvents === 'function') {
    const bindRestrict = bindBoardEvents;
    bindBoardEvents = function () {
      const r = bindRestrict.apply(this, arguments);
      try {
        $$('#jYouHand .hcard').forEach(el => {
          const prev = el.onclick;
          if (!prev || prev._rcCastGuard) return;
          const guard = function (ev) {
            try {
              if (!G.over && G.turn === 'you') {
                const idx = +el.dataset.hand;
                const card = idx >= 0 && G.you.hand[idx] != null ? cardOfSafe(G.you.hand[idx]) : null;
                const why = card ? castRefusal(G.you, card) : null;
                if (why) {
                  const msg = T('r.cantCast', { c: cardNameOf(card), why: T(why) });
                  if (typeof toast === 'function') toast(msg);
                  log(msg, 'you');
                  return;
                }
                const h0 = G.you.hand.length;
                const out = prev.call(el, ev);
                if (!(card && card.land) && G.you.hand.length < h0) noteSpell(G.you);
                return out;
              }
            } catch (e) {}
            return prev.call(el, ev);
          };
          guard._rcCastGuard = true;
          el.onclick = guard;
        });
      } catch (e) {}
      return r;
    };
  }

  /* ---------- hechizos con modos o con X del jugador ----------
     `castFromHand` los resuelve por su cuenta (`castResolved` de
     `adv-rules-2`), sin pasar por el `playFromHand` de arriba: para que cuenten
     también, se escucha el clic que confirma el modo o el valor de X, que sí es
     de esta capa. Solo cuenta si la carta sale de la mano (cerrar el selector
     con × no cuenta nada) y nunca una tierra. */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', function (ev) {
      try {
        const btn = ev && ev.target && ev.target.closest ? ev.target.closest('#advPick [data-i]') : null;
        if (!btn || !G || !G.you || !G.you.hand) return;
        const h0 = G.you.hand.length;
        setTimeout(() => {
          try { if (G.you && G.you.hand.length < h0) noteSpell(G.you); } catch (e) {}
        }, 0);
      } catch (e) {}
    }, true);
  }

  /* ---------- la vida nunca queda en negativo con la partida en marcha ----------
     Varias reglas bajan la vida por su cuenta (drenaje de «whenever you gain
     life», pérdidas de vida de una habilidad, sangrado) y no todas llaman a
     `checkLife`: la partida seguía jugándose con el marcador en valores
     imposibles (informes de «-2544»). Se cierra en cuanto un jugador llega a 0
     y la vida se deja a 0 para que el marcador nunca enseñe negativos. */
  let lifeGuardBusy = false;
  /* con la partida cerrada (o con la vida a 0) el marcador se queda en 0 */
  function clampLives() {
    if (typeof G === 'undefined' || !G || !G.you || !G.ai) return;
    /* Mesa de 3-4: la vida negativa se conserva tal cual (regla «puntos negativos»:
       -3, -7, -12; ganar vida te devuelve a positivo desde donde estabas). */
    if (G.seats && G.seats.length > 2) return;
    if (!Number.isFinite(G.you.life) || !Number.isFinite(G.ai.life)) return;
    if (G.over || G.you.life <= 0) G.you.life = Math.max(0, G.you.life);
    if (G.over || G.ai.life <= 0) G.ai.life = Math.max(0, G.ai.life);
  }
  function lifeGuard() {
    if (lifeGuardBusy) return;
    if (typeof G === 'undefined' || !G || !G.you || !G.ai) return;
    if (!Number.isFinite(G.you.life) || !Number.isFinite(G.ai.life)) return;
    lifeGuardBusy = true;
    try {
      if (!G.over && (G.you.life <= 0 || G.ai.life <= 0)) {
        try { if (typeof checkLife === 'function') checkLife(); } catch (e) {}
      }
      clampLives();
    } finally { lifeGuardBusy = false; }
  }
  /* `checkLife` cierra la partida y deja la vida a 0 en el mismo paso: así
     cualquier regla que baje la vida sin pintar el tablero tampoco deja
     marcadores negativos por medio. */
  if (typeof checkLife === 'function') {
    const lifeCheckBase = checkLife;
    checkLife = function () {
      const r = lifeCheckBase.apply(this, arguments);
      try { clampLives(); } catch (e) {}
      return r;
    };
  }
  /* `paintLife` se pinta desde `renderBoard` en el tablero único: es el punto
     por el que pasan todas las vidas que se enseñan. */
  if (typeof paintLife === 'function') {
    const lifePaintBase = paintLife;
    paintLife = function () {
      try { lifeGuard(); } catch (e) {}
      return lifePaintBase.apply(this, arguments);
    };
  }

  /* ---------- API para el banco de pruebas ---------- */
  window.RULES = {
    version: VERSION,
    sacrifice, sacrificeFor, pickVictim, poolFor, picker,
    applyScry, sacAbilities, generalAbilities, allAbilities, canUse, use, prowessPump, prowessClear, handleSacrifice,
    unblockable, canItBlock, handleCounters, handleExile, upgradeToken,
    landwalkOf, landwalkBlocked,
    finishUse, gyTargets, mentorEtb, gainLife, settleGain, taintedRemedyOf,
    protectedFrom, protQualities, dealDamage, shields, addShield, consumeShield, handleUnless,
    applyPrevention, modesOf, handleSpellDamage, handleCopy, copyPerm,
    /* el `applySpell` que envuelve la capa: el banco lo llama para comparar la
       predicción de objetivo de `handleSpellDamage` con la del motor */
    baseApplySpell: aplBase,
    /* restricciones estáticas (3.5): el banco las consulta con cartas sintéticas
       y reinicia el contador del turno entre casos */
    castRefusal, cannotLose, spellsThisTurn,
    lifeGuard,
    /* el selector flotante, para las capas que piden varios objetivos */
    picker,
    resetSpells: P => { CASTS.delete(P); }
  };
})();
