/* ============================================================
   herald-mass · efectos masivos con filtros (13 dic 2026)
   ------------------------------------------------------------
   El motor base trataba «destroy all creatures …» como «destruye
   todas las criaturas» aunque la frase llevase una condición
   («… with power 4 or greater», «… you control», «tapped …»), y no
   entendía «exile all», «return all … to their owners' hands» ni
   «put all … on the bottom of their owners' libraries».

   Esta capa lee esas frases, aplica el filtro de verdad y quita la
   cláusula del texto para que el resto del hechizo siga su curso.
   Si la frase contiene algo que no sabe interpretar, NO la toca y
   queda el comportamiento anterior (nunca destruye de más).

   Heraldo: un heraldo que saldría del campo vuelve a la zona de
   mando; nunca se deja una copia en cementerio, exilio, mano ni
   biblioteca. Las fichas dejan de existir al salir del campo.
   ============================================================ */
(function () {
  'use strict';
  if (window.__heraldMass) return;
  var low = function (s) { return String(s == null ? '' : s).toLowerCase(); };

  var NOUN = { creature: 'c', creatures: 'c', artifact: 'a', artifacts: 'a', enchantment: 'e', enchantments: 'e',
    land: 'l', lands: 'l', planeswalker: 'p', planeswalkers: 'p', permanent: 'x', permanents: 'x', token: 't', tokens: 't' };
  var KW = ['flying', 'reach', 'haste', 'trample', 'vigilance', 'deathtouch', 'lifelink', 'menace', 'defender',
    'first strike', 'double strike', 'hexproof', 'indestructible'];

  function typeOf(x) {
    var c = (x && x.card) || {};
    return low(c.type || c.type_line || c.tl || '');
  }
  function isLand(x) { return !!(x && x.card && x.card.land) || /\bland\b/.test(typeOf(x)); }
  function isCrea(x) { return !!(x && x.card && x.card.creature && !x.card.land) || (/\bcreature\b/.test(typeOf(x)) && !isLand(x)); }
  function kwOf(x, k) { try { return typeof hasKw === 'function' ? !!hasKw(x, k) : false; } catch (e) { return false; } }
  function powOf(x) { try { return typeof pwOf === 'function' ? pwOf(x) : (+x.card.power || 0); } catch (e) { return 0; } }
  function touOf(x) { try { return typeof thOf === 'function' ? thOf(x) : (+x.card.toughness || 0); } catch (e) { return 0; } }
  function cmcOf(x) { return Number(x && x.card && x.card.cmc) || 0; }

  /* Convierte «creatures with power 4 or greater» en un predicado. null = no lo entiendo. */
  function parseFilter(phrase) {
    var p = ' ' + low(phrase).replace(/\s+/g, ' ').trim() + ' ';
    var ctl = null;                                  /* null = ambos, 'you' | 'opp' */
    var m;
    if ((m = p.match(/ (?:you control|that you control) $/))) { ctl = 'you'; p = p.slice(0, m.index) + ' '; }
    else if ((m = p.match(/ (?:you don't control|your opponents control|an opponent controls|target opponent controls|target player controls|that player controls) $/))) { ctl = 'opp'; p = p.slice(0, m.index) + ' '; }
    var conds = [];
    var rx = [
      [/ with power (\d+) or (greater|more) /, function (n) { return function (x) { return powOf(x) >= n; }; }],
      [/ with power (\d+) or (less|fewer) /, function (n) { return function (x) { return powOf(x) <= n; }; }],
      [/ with toughness (\d+) or (greater|more) /, function (n) { return function (x) { return touOf(x) >= n; }; }],
      [/ with toughness (\d+) or (less|fewer) /, function (n) { return function (x) { return touOf(x) <= n; }; }],
      [/ with (?:mana value|converted mana cost) (\d+) or (greater|more) /, function (n) { return function (x) { return cmcOf(x) >= n; }; }],
      [/ with (?:mana value|converted mana cost) (\d+) or (less|fewer) /, function (n) { return function (x) { return cmcOf(x) <= n; }; }],
      [/ with (?:mana value|converted mana cost) (\d+) /, function (n) { return function (x) { return cmcOf(x) === n; }; }]
    ];
    rx.forEach(function (r) {
      var mm = p.match(r[0]);
      if (mm) { conds.push(r[1](+mm[1])); p = p.replace(r[0], ' '); }
    });
    KW.forEach(function (k) {
      var w = new RegExp(' without ' + k + ' ');
      var y = new RegExp(' with ' + k + ' ');
      if (w.test(p)) { conds.push(function (x) { return !kwOf(x, k); }); p = p.replace(w, ' '); }
      else if (y.test(p)) { conds.push(function (x) { return kwOf(x, k); }); p = p.replace(y, ' '); }
    });
    var words = p.trim().split(' ').filter(Boolean);
    var nouns = [], adj = [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (w === 'and' || w === 'or') continue;
      if (NOUN[w]) nouns.push(NOUN[w]);
      else adj.push(w);
    }
    if (!nouns.length) return null;
    var ok = true;
    adj.forEach(function (a) {
      if (a === 'attacking') conds.push(function (x) { return !!x.attacking; });
      else if (a === 'blocking') conds.push(function (x) { return !!x.blocking; });
      else if (a === 'tapped') conds.push(function (x) { return !!x.tapped; });
      else if (a === 'untapped') conds.push(function (x) { return !x.tapped; });
      else if (a === 'nonland') conds.push(function (x) { return !isLand(x); });
      else if (a === 'noncreature') conds.push(function (x) { return !isCrea(x); });
      else if (a === 'nonartifact') conds.push(function (x) { return !/artifact/.test(typeOf(x)); });
      else if (a === 'nonbasic') conds.push(function (x) { return !/basic/.test(typeOf(x)); });
      else if (a === 'basic') conds.push(function (x) { return /basic/.test(typeOf(x)); });
      else if (a === 'nonlegendary') conds.push(function (x) { return !/legendary/.test(typeOf(x)); });
      else if (a === 'legendary') conds.push(function (x) { return /legendary/.test(typeOf(x)); });
      else if (a === 'nontoken') conds.push(function (x) { return !x.token; });
      else ok = false;                                 /* palabra que no conozco: no adivino */
    });
    if (!ok) return null;
    function typeOk(x) {
      return nouns.some(function (n) {
        if (n === 'x') return true;
        if (n === 'c') return isCrea(x);
        if (n === 'l') return isLand(x);
        if (n === 'a') return /artifact/.test(typeOf(x));
        if (n === 'e') return /enchantment/.test(typeOf(x));
        if (n === 'p') return /planeswalker/.test(typeOf(x));
        if (n === 't') return !!x.token;
        return false;
      });
    }
    return function (x, owner, caster) {
      if (ctl === 'you' && owner !== caster) return false;
      if (ctl === 'opp' && owner === caster) return false;
      if (!typeOk(x)) return false;
      for (var j = 0; j < conds.length; j++) if (!conds[j](x)) return false;
      return true;
    };
  }

  function seatsOf() { return (G.seats && G.seats.length) ? G.seats : [G.you, G.ai]; }
  function nameOf(x) { try { return cardName(x.card); } catch (e) { return x.name; } }
  function say(txt, P) { try { logLine(txt, P === G.you ? 'you' : 'ai'); } catch (e) {} }
  var LOGS = {
    es: { destroy: '{c} destruye {t}', exile: '{c} exilia {t}', hand: '{c} devuelve {t} a la mano', lib: '{c} pone {t} al fondo de la biblioteca' },
    en: { destroy: '{c} destroys {t}', exile: '{c} exiles {t}', hand: '{c} returns {t} to hand', lib: '{c} puts {t} on the bottom of the library' },
    fr: { destroy: '{c} détruit {t}', exile: '{c} exile {t}', hand: '{c} renvoie {t} en main', lib: '{c} met {t} au fond de la bibliothèque' }
  };
  function L(k, c, t) {
    var lg = 'es'; try { lg = (typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es'; } catch (e) {}
    return (LOGS[lg] || LOGS.es)[k].replace('{c}', c).replace('{t}', t);
  }

  /* saca un permanente del campo hacia otra zona; el heraldo vuelve a la zona de mando */
  function leave(owner, x, dest) {
    owner.bf = owner.bf.filter(function (y) { return y !== x; });
    owner.bf.forEach(function (y) { if (y.equipTo === x.id) y.equipTo = null; });
    if (x.token || x._cmd) return;                  /* ficha: deja de existir; heraldo: a la zona de mando */
    if (dest === 'exile') owner.exile.push(x.name);
    else if (dest === 'hand') owner.hand.push(x.name);
    else if (dest === 'lib') owner.lib.push(x.name);  /* fondo: se roba del principio */
  }

  /* «Each creature gets -3/-3 until end of turn» (Pestilence-like, Shrivel, Languish…): afecta a todas
     las criaturas que cumplan el filtro, no a un objetivo. Solo con «until end of turn». */
  function handleMassPump(P, oracle, srcName) {
    var o = low(oracle), m, phrase, dp, dt, rx;
    if ((m = o.match(/\b(?:each|all) ([^.;]*?creatures?[^.;]*?) gets? ([+-]\d+)\/([+-]\d+) until end of turn/))) {
      phrase = m[1]; dp = +m[2]; dt = +m[3];
      rx = /\b(?:each|all) [^.;]*?creatures?[^.;]*? gets? [+-]\d+\/[+-]\d+ until end of turn\.?/i;
    } else if ((m = o.match(/\bcreatures (your opponents control|you don't control|you control) get ([+-]\d+)\/([+-]\d+) until end of turn/))) {
      phrase = 'creatures ' + m[1]; dp = +m[2]; dt = +m[3];
      rx = /\bcreatures (?:your opponents control|you don't control|you control) get [+-]\d+\/[+-]\d+ until end of turn\.?/i;
    } else return null;
    var pred = parseFilter(phrase);
    if (!pred) return null;
    var n = 0;
    seatsOf().forEach(function (S) {
      (S && S.bf || []).forEach(function (x) {
        if (!pred(x, S, P)) return;
        /* «hasta fin de turno»: se anota aparte (tempBoostP/T) para restarlo al limpiar el turno */
        x.a = (x.a || 0) + dp; x.b = (x.b || 0) + dt;
        x.tempBoostP = (x.tempBoostP || 0) + dp; x.tempBoostT = (x.tempBoostT || 0) + dt; n++;
      });
    });
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return String(oracle).replace(rx, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  /* ---------- un solo objetivo → biblioteca ----------
     «Put target creature on top of its owner's library» (Griptide), «… on the bottom …»,
     «… into its owner's library second from the top» (Oust) y «the owner of target … shuffles it
     into their library» (Chaos Warp). Se ignora la parte «then reveals…» de Chaos Warp. */
  var ORD = { second: 2, third: 3, fourth: 4, fifth: 5 };
  var PICK = { es: ['Elige objetivo', 'Objetivo de {c}'], en: ['Choose a target', 'Target for {c}'], fr: ['Choisissez une cible', 'Cible pour {c}'] };
  function langKey() { try { return ((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2); } catch (e) { return 'es'; } }
  function ownerOf(x) { var f = null; seatsOf().forEach(function (S) { if (S && (S.bf || []).indexOf(x) >= 0) f = S; }); return f; }
  function valueOf(x) { return powOf(x) + touOf(x) + cmcOf(x); }
  function targetable(x, card) {
    if (kwOf(x, 'hexproof') || kwOf(x, 'shroud')) return false;
    try { if (window.RULES && window.RULES.protectedFrom && window.RULES.protectedFrom(x, card)) return false; } catch (e) {}
    return true;
  }
  var LIBLOG = {
    es: { top: '{c} pone {t} encima de la biblioteca', bottom: '{c} pone {t} al fondo de la biblioteca', nth: '{c} mete {t} en la biblioteca', shuffle: '{c} baraja {t} en la biblioteca' },
    en: { top: '{c} puts {t} on top of the library', bottom: '{c} puts {t} on the bottom of the library', nth: '{c} puts {t} into the library', shuffle: '{c} shuffles {t} into the library' },
    fr: { top: '{c} met {t} sur la bibliothèque', bottom: '{c} met {t} au fond de la bibliothèque', nth: '{c} met {t} dans la bibliothèque', shuffle: '{c} mélange {t} dans la bibliothèque' }
  };
  function handleLibTarget(P, oracle, srcName, card) {
    var o = low(oracle), m, how, n = 1, phrase, rx;
    if ((m = o.match(/\bput target ([^.;]+?) on top of its owner'?s? library/))) { how = 'top'; phrase = m[1]; rx = /\bput target [^.;]+? on top of its owner'?s? library\.?/i; }
    else if ((m = o.match(/\bput target ([^.;]+?) on the bottom of its owner'?s? library/))) { how = 'bottom'; phrase = m[1]; rx = /\bput target [^.;]+? on the bottom of its owner'?s? library\.?/i; }
    else if ((m = o.match(/\bput target ([^.;]+?) into its owner'?s? library (second|third|fourth|fifth) from the top/))) { how = 'nth'; phrase = m[1]; n = ORD[m[2]]; rx = /\bput target [^.;]+? into its owner'?s? library (?:second|third|fourth|fifth) from the top\.?/i; }
    else if ((m = o.match(/\bthe owner of target ([^.;,]+?) shuffles it into their library/))) { how = 'shuffle'; phrase = m[1]; rx = /\bthe owner of target [^.;,]+? shuffles it into their library(?:, then reveals[^.]*\.?)?\.?/i; }
    else if ((m = o.match(/\btarget ([^.;,]+?)'s owner shuffles it into their library/))) { how = 'shuffle'; phrase = m[1]; rx = /\btarget [^.;,]+?'s owner shuffles it into their library\.?/i; }
    else return null;
    if (/attacking|blocking|spell|card|graveyard|player/.test(phrase)) return null;   /* otras plantillas: no las toco */
    var pred = parseFilter(phrase);
    if (!pred) return null;
    var foes = [];
    seatsOf().forEach(function (S) { if (S && S !== P) foes.push(S); });
    var pool = [];
    foes.forEach(function (S) { (S.bf || []).forEach(function (x) { if (pred(x, S, P) && targetable(x, card)) pool.push([S, x]); }); });
    function apply(pair) {
      if (!pair) return;
      var S = pair[0], x = pair[1];
      S.bf = S.bf.filter(function (y) { return y !== x; });
      S.bf.forEach(function (y) { if (y.equipTo === x.id) y.equipTo = null; });
      if (!x.token && !x._cmd) {                       /* ficha: desaparece; heraldo: a la zona de mando */
        if (how === 'top') S.lib.unshift(x.name);
        else if (how === 'bottom') S.lib.push(x.name);
        else if (how === 'nth') S.lib.splice(Math.min(n - 1, S.lib.length), 0, x.name);
        else { S.lib.push(x.name); try { S.lib = shuffle(S.lib); } catch (e) {} }
      }
      var lg = LIBLOG[langKey()] || LIBLOG.es;
      say(lg[how].replace('{c}', srcName).replace('{t}', nameOf(x)), P);
      try { checkDeaths(); renderBoard(); } catch (e) {}
    }
    if (pool.length) {
      var human = (P === G.you) && pool.length > 1 && window.RULES && typeof window.RULES.picker === 'function';
      if (human) {
        var tx = PICK[langKey()] || PICK.es;
        window.RULES.picker(tx[0], tx[1].replace('{c}', srcName),
          pool.map(function (pr) { return { label: nameOf(pr[1]) + ' · ' + powOf(pr[1]) + '/' + touOf(pr[1]), tip: nameOf(pr[1]), img: (typeof cardImg === 'function' ? cardImg(pr[1].card) : '') }; }),
          function (i) { apply(pool[i]); });
      } else {
        pool.sort(function (a, b) { return valueOf(b[1]) - valueOf(a[1]); });
        apply(pool[0]);
      }
    }
    return String(oracle).replace(rx, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  /* Ejecuta la primera frase masiva que entienda. Devuelve el texto restante o null si no tocó nada. */
  function handle(P, oracle, srcName) {
    var o = low(oracle);
    var verb = null, phrase = null, clauseRx = null, m;
    if ((m = o.match(/\b(destroy|exile) all ([^.;]+?)(?=[.;]|$)/))) { verb = m[1]; phrase = m[2]; clauseRx = /\b(?:destroy|exile) all [^.;]+\.?(?:\s*they can't be regenerated\.?)?/i; }
    else if ((m = o.match(/\breturn all ([^.;]+?) to their owners'? hands?(?=[.;]|$)/))) { verb = 'hand'; phrase = m[1]; clauseRx = /\breturn all [^.;]+? to their owners'? hands?\.?/i; }
    else if ((m = o.match(/\bput all ([^.;]+?) on the bottom of their owners'? libraries(?=[.;]|$)/))) { verb = 'lib'; phrase = m[1]; clauseRx = /\bput all [^.;]+? on the bottom of their owners'? libraries\.?/i; }
    if (!verb) return null;
    /* «destroy all creatures» sin filtro lo resuelve ya el motor base; aquí solo lo que él no sabe */
    var pred = parseFilter(phrase);
    if (!pred) return null;
    var hit = [];
    seatsOf().forEach(function (S) {
      if (!S) return;
      (S.bf || []).slice().forEach(function (x) { if (pred(x, S, P)) hit.push([S, x]); });
    });
    var did = 0;
    hit.forEach(function (h) {
      var S = h[0], x = h[1];
      if (verb === 'destroy') {
        var died = false;
        try { died = !!killPermanent(S, x); } catch (e) { died = false; }
        if (died) { did++; say(L('destroy', srcName, nameOf(x)), P); }
      } else {
        leave(S, x, verb);
        did++;
        say(L(verb, srcName, nameOf(x)), P);
      }
    });
    try { checkDeaths(); renderBoard(); } catch (e) {}
    return String(oracle).replace(clauseRx, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  function install() {
    if (typeof applySpell !== 'function' || applySpell.__heraldMass) return;
    var prev = applySpell;
    var wrapped = function (P, card, srcName, quiet) {
      try {
        if (P && card && typeof G !== 'undefined' && G && G.you) {
          var text = String(card.oracle || card.en || card.oracle_en || '');
          if (!/zoyowa's justice|shrouded shepherd|cleave shadows|sunfall|calamity's wake|Hurkyl's Final Meditation|Drag to the Bottom/i.test(String((card && card.name) || srcName || '')) && /\b(?:destroy|exile) all |\bput target [^.;]+ (?:on top of|on the bottom of|into) its owner|shuffles it into their library|\breturn all .* to their owners|\bput all .* on the bottom of their owners|\b(?:each|all) [^.;]*creatures?[^.;]* gets? [+-]\d|\bcreatures (?:your opponents control|you don't control|you control) get [+-]\d/i.test(text)) {
            var nm = srcName || (typeof cardName === 'function' ? cardName(card) : 'spell');
            var rest = handle(P, text, nm);
            if (rest === null) rest = handleMassPump(P, text, nm);
            if (rest === null) rest = handleLibTarget(P, text, nm, card);
            if (rest !== null) {
              if (!rest.trim()) return true;
              var c2 = Object.assign({}, card, { oracle: rest, en: rest, oracle_en: rest });
              var a = Array.prototype.slice.call(arguments); a[1] = c2;
              return prev.apply(this, a);
            }
          }
        }
      } catch (e) {}
      return prev.apply(this, arguments);
    };
    wrapped.__heraldMass = true;
    applySpell = wrapped;
  }
  window.__heraldMass = { parseFilter: parseFilter, handle: handle, handleMassPump: handleMassPump, handleLibTarget: handleLibTarget, install: install, version: 'herald-mass 1' };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
  window.addEventListener('load', install);
})();
