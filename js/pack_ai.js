/* ============================================================
   Heraldo · motor de sobres (pack-ai)
   Puntúa cada carta por valor, sinergia, función y curva, y monta
   sobres de 20 con criterio de draft: 8 criaturas repartidas por
   coste, 4 hechizos con al menos un quitador y una fuente de valor,
   dos candidatas a heraldo y topes de raras. También elige la mejor
   carta que te queda para un sobre, con el motivo.
   Solo lee cartas (nombre, coste, fuerza, texto, palabras clave):
   no toca reglas ni pintado. Si este archivo no se carga, el
   generador antiguo sigue funcionando.
   ============================================================ */
(function () {
  'use strict';

  var VERSION = '20261213a';
  var L = String((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
  if (['es', 'en', 'fr'].indexOf(L) < 0) L = 'es';

  /* ---------- lectura de la carta ---------- */
  function txt(c) { return String((c && (c.en || c.oracle || c.oracle_text)) || '').toLowerCase(); }
  function kws(c) { return (c && c.kw) || []; }
  function has(c, k) { return kws(c).indexOf(k) >= 0; }
  function cmc(c) { return (c && c.cmc) || 0; }
  function pw(c) { return (c && c.pow != null) ? +c.pow : 0; }
  function tou(c) { return (c && c.tou != null) ? +c.tou : 0; }
  function isCreature(c) { return !!(c && (c.creature || /creature/i.test(String(c.type || '')))); }

  var RE_REMOVAL = /destroy target|exile target|damage to (?:any target|target|each)|gets? -\d+\/-\d+|fights? (?:target|another)|counter target|return target (?:creature|nonland permanent|permanent|spell)[^.]{0,60}(?:owner'?s hand|top of)|tap target creature/;
  var RE_SWEEPER = /destroy all|exile all|deals? \d+ damage to each|each creature gets -\d+\/-\d+/;
  var RE_VALUE = /draw (?:a|two|three|four|\d+) cards?|create (?:a|an|one|two|three|four|\d+)[^.]{0,80}token|\+1\/\+1 counter|scry \d|surveil \d|search your library for (?:a|up to)[^.]{0,40}(?:land|card)|you gain \d+ life|look at the top \d+/;
  var RE_TRICK = /target creature gets \+|target creature you control gets \+|gains? (?:flying|trample|haste|deathtouch|lifelink|first strike)[^.]*until end of turn/;
  var RE_RAMP = /add \{[^}]+\}|search your library for (?:a|up to)[^.]*land/;
  var RE_GRAVE = /graveyard/;
  var RE_TOKEN = /create (?:a|an|one|two|three|four|\d+)[^.]{0,80}token/;
  var RE_CTR = /\+1\/\+1 counter/;
  var RE_SPELLS = /instant or sorcery|whenever you cast|noncreature spell/;
  var RE_ARTIFACT = /artifact/;
  var RE_LIFE = /gain \d+ life|lifelink/;
  var RE_SAC = /sacrifice/;

  var THEMES = [
    ['tokens', RE_TOKEN], ['sacrifice', RE_SAC], ['graveyard', RE_GRAVE],
    ['counters', RE_CTR], ['spells', RE_SPELLS], ['artifacts', RE_ARTIFACT],
    ['lifegain', RE_LIFE], ['removal', RE_REMOVAL]
  ];
  var KW_TRIBES = ['flying', 'trample', 'lifelink', 'deathtouch', 'first strike', 'menace', 'vigilance', 'haste', 'reach', 'flash'];

  /* ---------- roles ---------- */
  function isAdventure(c) {
    var t = txt(c);
    return isCreature(c) && /you may cast the creature later from exile/i.test(t);
  }
  function roles(c) {
    var t = txt(c), r = {};
    if (isCreature(c)) {
      r.creature = 1;
      if ((has(c, 'flying') || has(c, 'menace') || has(c, 'trample')) && cmc(c) <= 4) r.evasion = 1;
      if (cmc(c) >= 5 && (pw(c) >= 4 || tou(c) >= 5)) r.finisher = 1;
      if (cmc(c) <= 2) r.early = 1;
      /* Adventure: la aventura cuenta como removal/valor aunque sea criatura */
      if (isAdventure(c)) {
        if (RE_REMOVAL.test(t)) r.removal = 1;
        if (RE_VALUE.test(t)) r.value = 1;
        if (RE_SWEEPER.test(t)) r.sweeper = 1;
      }
    } else {
      if (RE_SWEEPER.test(t)) r.sweeper = 1;
      else if (RE_REMOVAL.test(t)) r.removal = 1;
      if (RE_VALUE.test(t)) r.value = 1;
      if (RE_TRICK.test(t)) r.trick = 1;
      if (RE_RAMP.test(t)) r.ramp = 1;
    }
    if (/aura/i.test(String(c.type || ''))) r.aura = 1;
    if (/equipment/i.test(String(c.type || ''))) r.equip = 1;
    return r;
  }

  function themes(c) {
    var t = txt(c), out = [];
    THEMES.forEach(function (p) { if (p[1].test(t)) out.push(p[0]); });
    return out;
  }

  /* ---------- valor base (0-10) ---------- */
  function valueScore(c) {
    if (!c || c.land) return 0;
    var t = txt(c), v = 4.4, m = cmc(c);
    if (isCreature(c)) {
      var body = pw(c) + tou(c);
      /* cuerpo esperado para el coste: 2 de cuerpo por maná, +1 por el primero */
      v += Math.max(-2.2, Math.min(2.4, (body - (2 * m + 1)) * 0.42));
      v += Math.min(2, kws(c).length * 0.42);
      if (has(c, 'defender')) v -= 0.8;
      if (m >= 7 && body < 9) v -= 0.9;
      if (m <= 2 && body >= 4) v += 0.5;
    } else {
      if (RE_SWEEPER.test(t)) v += 1.6;
      else if (RE_REMOVAL.test(t)) v += 1.3;
      if (RE_VALUE.test(t)) v += 0.8;
      if (RE_RAMP.test(t)) v += 0.4;
      if (/aura/i.test(String(c.type || ''))) v -= 1.0;
      if (/\{x\}/i.test(String(c.mana || ''))) v -= 0.4;
      if (m >= 6) v -= 0.5;
    }
    var r = String(c.rarity || '');
    v += r === 'mythic' ? 0.7 : r === 'rare' ? 0.5 : r === 'uncommon' ? 0.2 : 0;
    return Math.max(0, Math.min(10, v));
  }

  /* ---------- función que pide el sobre ---------- */
  var NEED_CREATURES = { early: 3, mid: 3, late: 2 };   /* 8 criaturas: ≤2, 3-4, 5+ */
  function band(m) { return m <= 2 ? 'early' : m <= 4 ? 'mid' : 'late'; }

  function stats(list) {
    var cards = (list || []).filter(function (c) { return c && !c.land; });
    var s = { n: cards.length, creatures: 0, spells: 0, removal: 0, value: 0, tricks: 0,
      bands: { early: 0, mid: 0, late: 0 }, themes: {}, keywords: {}, avg: 0, rare: 0, mythic: 0, stars: 0 };
    var sum = 0;
    cards.forEach(function (c) {
      var r = roles(c), m = cmc(c);
      sum += m;
      if (isCreature(c)) { s.creatures++; s.bands[band(m)]++; }
      else s.spells++;
      if (r.removal || r.sweeper) s.removal++;
      if (r.value) s.value++;
      if (r.trick) s.tricks++;
      if (isCreature(c) && m >= 3 && kws(c).length) s.stars++;
      themes(c).forEach(function (t) { s.themes[t] = (s.themes[t] || 0) + 1; });
      kws(c).forEach(function (k) { s.keywords[k] = (s.keywords[k] || 0) + 1; });
      if (c.rarity === 'rare') s.rare++;
      if (c.rarity === 'mythic') s.mythic++;
    });
    s.avg = cards.length ? sum / cards.length : 0;
    return s;
  }

  /* ---------- sinergia con lo que ya hay (0-6) ---------- */
  function synergyScore(c, list) {
    if (!c || c.land) return 0;
    var s = stats(list), sc = 0;
    /* mismas palabras clave que tus criaturas: volar con volar, etc. */
    kws(c).forEach(function (k) {
      if (KW_TRIBES.indexOf(k) < 0) return;
      if ((s.keywords[k] || 0) >= 2) sc += 0.45;
    });
    /* mismos temas: fichas con fichas, cementerio con cementerio */
    themes(c).forEach(function (t) {
      var n = s.themes[t] || 0;
      if (t !== 'removal' && n >= 2) sc += 0.7;
    });
    /* huecos de función: lo que al sobre le falta vale más */
    var r = roles(c);
    if ((r.removal || r.sweeper) && s.removal === 0) sc += 1.4;
    else if ((r.removal || r.sweeper) && s.removal >= 3) sc -= 0.6;
    if (r.value && s.value === 0) sc += 0.8;
    if (r.trick && s.tricks >= 2) sc -= 0.3;
    /* huecos de curva */
    if (isCreature(c)) {
      var b = band(cmc(c));
      if (s.bands[b] < NEED_CREATURES[b]) sc += 0.9;
      else if (s.bands[b] >= NEED_CREATURES[b] + 1) sc -= 0.7;
    }
    return Math.max(-2, Math.min(6, sc));
  }

  function roleWeight(c, list) {
    var s = stats(list), r = roles(c), w = 0;
    if (!isCreature(c) && (r.removal || r.sweeper) && s.removal === 0) w += 1.6;
    if (!isCreature(c) && r.value && s.value === 0) w += 0.9;
    if (isCreature(c)) {
      var b = band(cmc(c));
      if (s.bands[b] < NEED_CREATURES[b]) w += 1.1;
    }
    if (isCreature(c) && cmc(c) >= 3 && kws(c).length && s.stars < 2) w += 0.7;
    return w;
  }

  function totalScore(c, list) {
    return valueScore(c) * 1.0 + synergyScore(c, list) * 1.35 + roleWeight(c, list);
  }

  /* ---------- azar con semilla ---------- */
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function capsOk(c, list) {
    var rm = (list || []).filter(function (x) { return x.rarity === 'rare' || x.rarity === 'mythic'; }).length;
    if ((c.rarity === 'rare' || c.rarity === 'mythic') && rm >= 2) return false;
    if (c.rarity === 'mythic' && (list || []).some(function (x) { return x.rarity === 'mythic'; })) return false;
    if (/aura/i.test(String(c.type || '')) && (list || []).some(function (x) { return /aura/i.test(String(x.type || '')); })) return false;
    if (/equipment/i.test(String(c.type || '')) && (list || []).some(function (x) { return /equipment/i.test(String(x.type || '')); })) return false;
    if (isCreature(c) && has(c, 'defender') && (list || []).some(function (x) { return isCreature(x) && has(x, 'defender'); })) return false;
    return true;
  }

  /* elige entre los mejores con un poco de azar: dos sobres no salen iguales */
  function choose(cards, list, rand, used) {
    var pool = cards.filter(function (c) {
      return c && !c.land && !used[c.name] && capsOk(c, list);
    });
    if (!pool.length) return null;
    var scored = pool.map(function (c) { return { c: c, s: totalScore(c, list) }; })
      .sort(function (a, b) { return b.s - a.s; });
    var top = scored.slice(0, Math.min(4, scored.length));
    /* el mejor pesa más, pero el 3.º y 4.º aún pueden salir */
    var weights = [1, 0.55, 0.3, 0.15].slice(0, top.length);
    var tot = weights.reduce(function (a, b) { return a + b; }, 0), r = rand() * tot;
    for (var i = 0; i < top.length; i++) { r -= weights[i]; if (r <= 0) return top[i].c; }
    return top[0].c;
  }

  /* ---------- sobre de 12 hechizos ---------- */
  function buildPack(cards, opts) {
    opts = opts || {};
    var seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 2147483647);
    var rand = rng(seed);
    var picked = (opts.seedCards || []).slice();
    var used = {};
    picked.forEach(function (c) { used[c.name] = 1; });
    var all = (cards || []).filter(function (c) { return c && !c.land; });

    function need(n, extra) {
      for (var i = 0; i < n; i++) {
        var c = choose(all.filter(extra), picked, rand, used);
        if (!c) return;
        picked.push(c); used[c.name] = 1;
      }
    }
    var s = stats(picked);
    /* 1) huecos de función primero: quitador, valor */
    if (s.removal === 0) need(1, function (c) { return !isCreature(c) && (roles(c).removal || roles(c).sweeper); });
    if (stats(picked).value === 0) need(1, function (c) { return !isCreature(c) && roles(c).value; });
    /* 2) curva de criaturas: 3 de ≤2, 3 de 3-4, 2 de 5+ */
    s = stats(picked);
    ['early', 'mid', 'late'].forEach(function (b) {
      var falta = Math.max(0, NEED_CREATURES[b] - s.bands[b]);
      need(falta, function (c) { return isCreature(c) && band(cmc(c)) === b; });
    });
    /* 3) criaturas que falten hasta 8 */
    s = stats(picked);
    need(Math.max(0, 8 - s.creatures), function (c) { return isCreature(c); });
    /* 4) hechizos hasta 4 */
    s = stats(picked);
    need(Math.max(0, 4 - s.spells), function (c) { return !isCreature(c); });
    /* 5) si el set no da, se rellena con lo que haya */
    need(Math.max(0, 12 - picked.length), function () { return true; });
    /* 6) dos candidatas a heraldo: criatura de 3+ con habilidad */
    var guard = 3;
    while (stats(picked).stars < 2 && guard-- > 0) {
      var weak = picked.filter(function (c) { return isCreature(c) && !(cmc(c) >= 3 && kws(c).length); })
        .sort(function (a, b) { return valueScore(a) - valueScore(b); })[0];
      var cand = choose(all.filter(function (c) { return isCreature(c) && cmc(c) >= 3 && kws(c).length; }), picked, rand, used);
      if (!weak || !cand) break;
      picked.splice(picked.indexOf(weak), 1, cand);
      used[cand.name] = 1;
    }
    return picked.slice(0, 12);
  }

  /* ---------- la mejor carta que queda, con motivos ---------- */
  var T = {
    es: {
      best: 'Mejor carta para este sobre', score: 'Nota', add: 'Añadir al sobre',
      vTop: 'Es la de más valor de lo que queda ({s}/10): {d}.',
      vGood: 'Buen valor para su coste ({s}/10): {d}.',
      removalNone: 'Te falta un quitador: no tienes ninguno.',
      removalSome: 'Ya tienes {n} quitadores; no hace falta otro.',
      valueNone: 'No tienes ninguna fuente de valor (robar, fichas, contadores).',
      theme: 'Encaja con tus {n} cartas de {t}.',
      curve: 'Rellena tu hueco de coste {b} (tienes {n}, van {t}).',
      curveFull: 'Tu curva de {b} ya está llena ({n}).',
      star: 'Candidata a heraldo: criatura de coste {m} con habilidad.',
      rareCap: 'Cuidado: ya llevas dos raras o míticas.',
      none: 'No queda ninguna carta legal para este sobre.'
    },
    en: {
      best: 'Best card for this pack', score: 'Score', add: 'Add to pack',
      vTop: 'It is the best value left ({s}/10): {d}.',
      vGood: 'Good value for its cost ({s}/10): {d}.',
      removalNone: 'You have no removal: you need one.',
      removalSome: 'You already have {n} removal spells; one more is not needed.',
      valueNone: 'You have no value source (draw, tokens, counters).',
      theme: 'It fits your {n} {t} cards.',
      curve: 'It fills your {b} slot (you have {n}, target {t}).',
      curveFull: 'Your {b} curve is full ({n}).',
      star: 'Herald candidate: a {m}-drop creature with an ability.',
      rareCap: 'Careful: you already have two rares or mythics.',
      none: 'No legal card left for this pack.'
    },
    fr: {
      best: 'Meilleure carte pour ce paquet', score: 'Note', add: 'Ajouter au paquet',
      vTop: 'C’est la meilleure valeur restante ({s}/10) : {d}.',
      vGood: 'Bonne valeur pour son coût ({s}/10) : {d}.',
      removalNone: 'Il vous manque une carte de retrait.',
      removalSome: 'Vous avez déjà {n} cartes de retrait ; inutile d’en ajouter.',
      valueNone: 'Vous n’avez aucune source de valeur (pioche, jetons, marqueurs).',
      theme: 'Elle va avec vos {n} cartes de {t}.',
      curve: 'Elle remplit votre case de coût {b} (vous en avez {n}, visé {t}).',
      curveFull: 'Votre courbe de {b} est pleine ({n}).',
      star: 'Candidate héraut : créature de coût {m} avec capacité.',
      rareCap: 'Attention : vous avez déjà deux rares ou mythiques.',
      none: 'Aucune carte légale restante pour ce paquet.'
    }
  };
  var BAND_NAME = { es: { early: '2 o menos', mid: '3-4', late: '5 o más' },
    en: { early: '2 or less', mid: '3-4', late: '5 or more' },
    fr: { early: '2 ou moins', mid: '3-4', late: '5 ou plus' } };
  var THEME_NAME = {
    es: { tokens: 'fichas', sacrifice: 'sacrificio', graveyard: 'cementerio', counters: 'contadores', spells: 'hechizos', artifacts: 'artefactos', lifegain: 'ganar vida', removal: 'quitadores' },
    en: { tokens: 'tokens', sacrifice: 'sacrifice', graveyard: 'graveyard', counters: 'counters', spells: 'spells', artifacts: 'artifacts', lifegain: 'lifegain', removal: 'removal' },
    fr: { tokens: 'jetons', sacrifice: 'sacrifice', graveyard: 'cimetière', counters: 'marqueurs', spells: 'sorts', artifacts: 'artefacts', lifegain: 'gain de vie', removal: 'retraits' }
  };

  function brief(c) {
    if (!c) return '';
    if (isCreature(c)) {
      var k = kws(c).slice(0, 3).join(', ');
      return pw(c) + '/' + tou(c) + (k ? ' · ' + k : '');
    }
    var tp = String(c.type || '').split('—')[0].trim();
    return tp + (c.mana ? ' · ' + c.mana : '');
  }

  function pickBest(cards, list, opts) {
    opts = opts || {};
    var T2 = T[L] || T.es, N = BAND_NAME[L] || BAND_NAME.es;
    var used = {};
    (list || []).forEach(function (x) { used[String(x && x.name || '').toLowerCase()] = 1; });
    var pool = (cards || []).filter(function (c) { return c && !c.land && !used[String(c.name).toLowerCase()]; });
    if (!pool.length) return { card: null, reasons: [T2.none] };
    var scored = pool.map(function (c) { return { c: c, s: totalScore(c, list) }; })
      .sort(function (a, b) { return b.s - a.s; });
    var best = scored[0].c;
    var s = stats(list), r = roles(best), v = valueScore(best);
    var reasons = [];
    var topValue = pool.slice().sort(function (a, b) { return valueScore(b) - valueScore(a); })[0];
    if (topValue === best) reasons.push(T2.vTop.replace('{s}', v.toFixed(1)).replace('{d}', brief(best)));
    else if (v >= 5.5) reasons.push(T2.vGood.replace('{s}', v.toFixed(1)).replace('{d}', brief(best)));
    if ((r.removal || r.sweeper)) {
      reasons.push(s.removal === 0 ? T2.removalNone : T2.removalSome.replace('{n}', s.removal));
    } else if (r.value && s.value === 0) reasons.push(T2.valueNone);
    if (isCreature(best)) {
      var b = band(cmc(best));
      if (s.bands[b] < NEED_CREATURES[b]) {
        reasons.push(T2.curve.replace('{b}', N[b]).replace('{n}', s.bands[b]).replace('{t}', NEED_CREATURES[b]));
      } else if (s.bands[b] >= NEED_CREATURES[b] + 1) {
        reasons.push(T2.curveFull.replace('{b}', N[b]).replace('{n}', s.bands[b]));
      }
    }
    var th = themes(best).filter(function (t) { return t !== 'removal' && (s.themes[t] || 0) >= 2; });
    if (th.length) {
      var t0 = th[0];
      reasons.push(T2.theme.replace('{n}', s.themes[t0]).replace('{t}', (THEME_NAME[L] || THEME_NAME.es)[t0] || t0));
    }
    if (isCreature(best) && cmc(best) >= 3 && kws(best).length && s.stars < 2) {
      reasons.push(T2.star.replace('{m}', cmc(best)));
    }
    if ((best.rarity === 'rare' || best.rarity === 'mythic') && s.rare + s.mythic >= 2) reasons.push(T2.rareCap);
    return { card: best, score: v, reasons: reasons.slice(0, 4) };
  }

  function describe(list) {
    var s = stats(list);
    s.avgValue = 0;
    var n = 0;
    (list || []).forEach(function (c) { if (c && !c.land) { s.avgValue += valueScore(c); n++; } });
    s.avgValue = n ? s.avgValue / n : 0;
    return s;
  }

  window.__packAI = {
    version: VERSION, valueScore: valueScore, synergyScore: synergyScore, totalScore: totalScore,
    roles: roles, themes: themes, stats: stats, describe: describe,
    buildPack: buildPack, pickBest: pickBest, brief: brief, NEED_CREATURES: NEED_CREATURES
  };
  window.__heraldPackAI = window.__packAI;
})();
