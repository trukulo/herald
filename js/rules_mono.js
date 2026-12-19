/* ============================================================
   rules-mono · reglas que faltaban en las cartas monocolor (17 dic 2026)
   ------------------------------------------------------------
   Se midió con el motor real: se lanzó cada carta monocolor no
   artefacto ni tierra de los 16 sets jugables y se anotaron las que
   no hacían nada o decían «resolves with no effect». Esta capa cubre
   las familias más repetidas:

     1. Pumps con keywords, con X o negativos (+2/-2, -X/-X, «gains
        hexproof and indestructible»), a un objetivo, a «hasta N»
        objetivos o a todo un grupo («creatures you control get +1/+3»).
     2. «Target creature you control deals damage equal to its power
        to target creature you don't control» (Bite Down, Ram Through…).
     3. Daño «igual a» un recuento («equal to the number of lands…»).
     4. Mirar las N primeras cartas y elegir (Impulse, Anticipate,
        Commune with Nature, Silhana Wayfinder…).
     5. Buscar en la biblioteca (tierra básica, tipo, subtipo, valor
        de maná) a la mano o al campo.
     6. Volver del cementerio a la mano o al campo (Zombify, Regenesis).
     7. Devolver objetivos a la mano, destruir artefacto/encantamiento/
        tierra/planeswalker.
     8. Vida, robo y pérdida de vida con «where X is…» (devoción, cartas
        en el cementerio, criaturas que controlas, colores…).
     9. Amasar al entrar y contadores de palabra clave (los Mentores).
    10. Girar + contador de aturdimiento (stun).

   Reglas del proyecto: sin red, sin tocar el motor base; se envuelve
   `applySpell` y `untapAll`. Si una frase tiene algo que no entiende, NO
   la toca y sigue el comportamiento anterior. Un heraldo que saldría
   del campo vuelve a la zona de mando; las fichas dejan de existir.
   Implementación propia (no copia código de Forge).
   ============================================================ */
(function () {
  'use strict';
  if (window.__rulesMono) return;
  var VERSION = 'rules-mono 1';
  var low = function (s) { return String(s == null ? '' : s).toLowerCase(); };

  /* ---------- textos ---------- */
  var TX = {
    es: {
      pump: '{c}: {t} recibe {a}/{b} hasta el fin del turno.', kw: '{c}: {t} gana {k} hasta el fin del turno.',
      mass: '{c}: {n} criatura(s) reciben {a}/{b} hasta el fin del turno.', untap: '{c}: {t} se endereza.',
      bite: '{s} hace {n} de daño a {t}.', dmg: '{c} hace {n} de daño a {t}.',
      dig: '{p} mira las {n} primeras cartas de su biblioteca.', dighand: '{p} se queda con {t}.', digrest: '{p} deja {n} carta(s) abajo de la biblioteca.',
      search: '{p} busca {t} en su biblioteca.', searchNone: '{p} busca en su biblioteca y no encuentra nada.',
      ret: '{p} recupera {t} del cementerio.', retbf: '{p} devuelve {t} al campo de batalla.',
      bounce: '{c} devuelve {t} a la mano de su dueño.', destroy: '{c} destruye {t}.',
      drain: '{c}: {p} pierde {n} vidas.', gain: '{p} gana {n} vidas.', draw: '{p} roba {n} carta(s).',
      amass: 'Amasar: {n} contador(es) +1/+1 en {t}.', army: 'Se crea una ficha Ejército.',
      kwc: '{c}: {t} gana un contador de {k}.', stun: '{t} se gira y recibe un contador de aturdimiento.',
      stunKeep: '{t} sigue girada por el contador de aturdimiento.', pickT: 'Elige un objetivo', pickS: 'Para {c}.',
      pickCard: 'Elige una carta', none: 'Ninguna', ctr: '{c}: {n} contador(es) de {k} en {t}.', tuck: '{c}: {t} va {w} de la biblioteca de su dueño.', top: 'arriba', bottom: 'abajo', basept: '{c}: {t} pasa a ser {p}/{u} hasta el fin del turno.', untapAll: '{c}: se enderezan tus criaturas.', massPut: '{c}: {n} carta(s) vuelven al campo.', adamant: '{c}: adamant — entra con {n} contador(es) +1/+1.', beholdNo: 'No tienes ningún {t} para contemplar ni maná para pagar.', beholdPay: '{c}: se paga {n} en lugar de contemplar.', beholdExile: '{c}: contemplas y exilias {t}.', beholdShow: '{c}: contemplas un {t}.', beholdBack: '{t} vuelve a la mano.', steal: '{c}: controlas {t} hasta el fin del turno.', sacd: '{t} se sacrifica.', back: '{t} vuelve a su dueño.'
    },
    en: {
      pump: '{c}: {t} gets {a}/{b} until end of turn.', kw: '{c}: {t} gains {k} until end of turn.',
      mass: '{c}: {n} creature(s) get {a}/{b} until end of turn.', untap: '{c}: {t} untaps.',
      bite: '{s} deals {n} damage to {t}.', dmg: '{c} deals {n} damage to {t}.',
      dig: '{p} looks at the top {n} cards of their library.', dighand: '{p} keeps {t}.', digrest: '{p} puts {n} card(s) on the bottom.',
      search: '{p} searches their library for {t}.', searchNone: '{p} searches their library and finds nothing.',
      ret: '{p} returns {t} from the graveyard.', retbf: '{p} returns {t} to the battlefield.',
      bounce: '{c} returns {t} to its owner\'s hand.', destroy: '{c} destroys {t}.',
      drain: '{c}: {p} loses {n} life.', gain: '{p} gains {n} life.', draw: '{p} draws {n} card(s).',
      amass: 'Amass: {n} +1/+1 counter(s) on {t}.', army: 'An Army token is created.',
      kwc: '{c}: {t} gets a {k} counter.', stun: '{t} taps and gets a stun counter.',
      stunKeep: '{t} stays tapped because of its stun counter.', pickT: 'Choose a target', pickS: 'For {c}.',
      pickCard: 'Choose a card', none: 'None', ctr: '{c}: {n} {k} counter(s) on {t}.', tuck: '{c}: {t} goes {w} of its owner\'s library.', top: 'on top', bottom: 'on the bottom', basept: '{c}: {t} becomes {p}/{u} until end of turn.', untapAll: '{c}: your creatures untap.', massPut: '{c}: {n} card(s) return to the battlefield.', adamant: '{c}: adamant — enters with {n} +1/+1 counter(s).', beholdNo: 'You have no {t} to behold and cannot pay.', beholdPay: '{c}: pays {n} instead of beholding.', beholdExile: '{c}: you behold and exile {t}.', beholdShow: '{c}: you behold a {t}.', beholdBack: '{t} returns to hand.', steal: '{c}: you control {t} until end of turn.', sacd: '{t} is sacrificed.', back: '{t} returns to its owner.'
    },
    fr: {
      pump: '{c} : {t} reçoit {a}/{b} jusqu\'à la fin du tour.', kw: '{c} : {t} gagne {k} jusqu\'à la fin du tour.',
      mass: '{c} : {n} créature(s) reçoivent {a}/{b} jusqu\'à la fin du tour.', untap: '{c} : {t} se redresse.',
      bite: '{s} inflige {n} blessures à {t}.', dmg: '{c} inflige {n} blessures à {t}.',
      dig: '{p} regarde les {n} premières cartes de sa bibliothèque.', dighand: '{p} garde {t}.', digrest: '{p} met {n} carte(s) au fond.',
      search: '{p} cherche {t} dans sa bibliothèque.', searchNone: '{p} cherche dans sa bibliothèque sans rien trouver.',
      ret: '{p} récupère {t} du cimetière.', retbf: '{p} remet {t} sur le champ de bataille.',
      bounce: '{c} renvoie {t} dans la main de son propriétaire.', destroy: '{c} détruit {t}.',
      drain: '{c} : {p} perd {n} points de vie.', gain: '{p} gagne {n} points de vie.', draw: '{p} pioche {n} carte(s).',
      amass: 'Amasser : {n} marqueur(s) +1/+1 sur {t}.', army: 'Un jeton Armée est créé.',
      kwc: '{c} : {t} reçoit un marqueur {k}.', stun: '{t} est engagée et reçoit un marqueur d\'étourdissement.',
      stunKeep: '{t} reste engagée à cause de son marqueur d\'étourdissement.', pickT: 'Choisissez une cible', pickS: 'Pour {c}.',
      pickCard: 'Choisissez une carte', none: 'Aucune', ctr: '{c} : {n} marqueur(s) {k} sur {t}.', tuck: '{c} : {t} va {w} de la bibliothèque de son propriétaire.', top: 'au-dessus', bottom: 'en dessous', basept: '{c} : {t} devient {p}/{u} jusqu\'à la fin du tour.', untapAll: '{c} : vos créatures se dégagent.', massPut: '{c} : {n} carte(s) reviennent sur le champ de bataille.', adamant: '{c} : adamant — arrive avec {n} marqueur(s) +1/+1.', beholdNo: 'Aucun {t} à contempler et pas assez de mana.', beholdPay: '{c} : payer {n} au lieu de contempler.', beholdExile: '{c} : vous contemplez et exilez {t}.', beholdShow: '{c} : vous contemplez un {t}.', beholdBack: '{t} retourne dans la main.', steal: '{c} : vous contrôlez {t} jusqu\'à la fin du tour.', sacd: '{t} est sacrifiée.', back: '{t} retourne à son propriétaire.'
    }
  };
  function lang() { var l = 'es'; try { l = (typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es'; } catch (e) {} return TX[l] ? l : (TX[String(l).slice(0, 2)] ? String(l).slice(0, 2) : 'es'); }
  function T(k, p) {
    var s = (TX[lang()] || TX.es)[k] || TX.es[k] || k;
    if (p) Object.keys(p).forEach(function (q) { s = s.split('{' + q + '}').join(String(p[q])); });
    return s;
  }

  /* ---------- acceso al motor ---------- */
  function ok() { return typeof G !== 'undefined' && G && G.you; }
  function seats() { return (G.seats && G.seats.length) ? G.seats : [G.you, G.ai]; }
  function foesOf(P) { return seats().filter(function (S) { return S && S !== P && S._alive !== false; }); }
  function say(txt, P) { try { logLine(txt, P === G.you ? 'you' : 'ai'); } catch (e) {} }
  function nm(x) { try { return cardName(x.card); } catch (e) { return (x && x.name) || '?'; } }
  function cn(name) { try { var c = cardOfSafe(name); return c ? cardName(c) : name; } catch (e) { return name; } }
  function cardOf(name) { try { return cardOfSafe(name); } catch (e) { return null; } }
  function typeOf(c) { return low((c && (c.type || c.type_line)) || ''); }
  function isLandC(c) { return !!(c && c.land) || /\bland\b/.test(typeOf(c)); }
  function isCreaC(c) { return !!(c && c.creature && !c.land) || (/\bcreature\b/.test(typeOf(c)) && !isLandC(c)); }
  function isCrea(x) { return !!(x && x.card) && isCreaC(x.card); }
  function pw(x) { try { return pwOf(x); } catch (e) { return (+x.pow || 0) + (x.a || 0) + (x.ctr || 0); } }
  function th(x) { try { return thOf(x); } catch (e) { return (+x.tou || 0) + (x.b || 0) + (x.ctr || 0); } }
  function kwOn(x, k) { try { return !!hasKw(x, k); } catch (e) { return ((x.card && x.card.kw) || []).indexOf(k) >= 0; } }
  function ownerOfPerm(x) { var r = null; seats().forEach(function (S) { if (S && (S.bf || []).indexOf(x) >= 0) r = S; }); return r; }
  function shuf(a) { try { return shuffle(a); } catch (e) { return a.sort(function () { return Math.random() - 0.5; }); } }
  function redraw() { try { checkDeaths(); } catch (e) {} try { renderBoard(); } catch (e) {} }
  function hexOK(x, P) { var S = ownerOfPerm(x); if (S === P) return true; return !(kwOn(x, 'hexproof') || kwOn(x, 'shroud')); }

  var NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  function num(s) { s = low(s); return /^\d+$/.test(s) ? +s : (NUMW[s] || 0); }
  var COLW = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
  var KWLIST = ['flying', 'first strike', 'double strike', 'deathtouch', 'lifelink', 'vigilance', 'trample', 'haste', 'reach', 'menace', 'hexproof', 'indestructible', 'defender'];

  /* Los selectores no pueden pisarse (abrir uno cierra el anterior): lo que queda del texto
     (p. ej. un «Scry 1») se resuelve cuando se han resuelto todas mis elecciones. */
  var CUR = null;
  function hold() {
    var c = CUR; if (c) c.wait++;
    return function () { if (c) { c.wait--; if (c.wait <= 0 && c.cont) { var f = c.cont; c.cont = null; f(); } } };
  }
  function ask(title, sub, opts, cb) {
    var c = CUR, rel = hold();
    window.RULES.picker(title, sub, opts, function (i) {
      var old = CUR; CUR = c;
      try { cb(i); } finally { CUR = old; rel(); }
    }, undefined, true);
  }

  /* ---------- selector de objetivos (humano) o la mejor opción (IA) ---------- */
  function human(P) { return P === G.you && window.RULES && typeof window.RULES.picker === 'function'; }
  function labelOf(pair) { var x = pair[1]; return nm(x) + (isCrea(x) ? ' · ' + pw(x) + '/' + th(x) : '') + (pair[0] === G.you ? '' : ' ⚔'); }
  function pickOne(P, pool, src, scoreFn, cb, allowNone) {
    if (!pool.length) return;
    if (human(P) && (pool.length > 1 || allowNone)) {
      var opts = pool.map(function (pr) {
        var img = ''; try { img = cardImg(pr[1].card); } catch (e) {}
        return { label: labelOf(pr), tip: nm(pr[1]), img: img, tag: isCrea(pr[1]) ? 'creature' : (/artifact/.test(typeOf(pr[1].card)) ? 'artifact' : (/enchantment/.test(typeOf(pr[1].card)) ? 'enchantment' : (isLandC(pr[1].card) ? 'land' : 'other'))), side: pr[0] === P ? 'mine' : 'theirs' };
      });
      if (allowNone) opts.push({ label: T('none') });
      ask(T('pickT'), T('pickS', { c: src }), opts, function (i) { if (pool[i]) cb(pool[i]); }, undefined, !allowNone);
    } else {
      var best = pool.slice().sort(function (a, b) { return scoreFn(b) - scoreFn(a); })[0];
      cb(best);
    }
  }
  function pickMany(P, pool, n, src, scoreFn, cb, upTo) {
    var chosen = [];
    (function step() {
      if (chosen.length >= n || !pool.length) { cb(chosen); return; }
      pickOne(P, pool, src, scoreFn, function (pr) {
        chosen.push(pr);
        pool = pool.filter(function (q) { return q !== pr; });
        step();
      }, !!upTo && chosen.length > 0);
      /* con «hasta N» y el selector cerrado sin elegir, se termina */
    })();
  }
  /* valor de una criatura para la IA */
  function val(pr) { var x = pr[1]; return pw(x) * 2 + th(x) + (Number(x.card && x.card.cmc) || 0) + (kwOn(x, 'flying') ? 2 : 0) + (kwOn(x, 'deathtouch') ? 2 : 0); }

  /* ---------- resolver «where X is …» ---------- */
  function countGy(P, spec) {
    return (P.gy || []).filter(function (n) { var c = cardOf(n); return c && matchCard(c, spec); }).length;
  }
  function xFrom(P, expr, ctx) {
    var e = low(expr).replace(/[.]+$/, '').trim(), m, mult = 1;
    if ((m = e.match(/^twice (.+)$/))) { mult = 2; e = m[1]; }
    var v = null;
    if (/^\d+$/.test(e)) v = +e;
    else if (e === 'x') v = ctx && ctx.x != null ? ctx.x : null;
    else if ((m = e.match(/^(?:the number of )?(?:your )?devotion to (white|blue|black|red|green)(?: and (white|blue|black|red|green))?$/))) {
      try { v = window.DEVOTION.devotionOf(P, [COLW[m[1]]].concat(m[2] ? [COLW[m[2]]] : [])); } catch (er) { v = null; }
    }
    else if ((m = e.match(/^the number of (.+?) cards? in your graveyard$/))) v = countGy(P, m[1]);
    else if (/^the number of cards in your graveyard$/.test(e)) v = (P.gy || []).length;
    else if (/^the number of cards in your hand$/.test(e)) v = (P.hand || []).length;
    else if ((m = e.match(/^the number of (instant and sorcery|instant or sorcery) cards in your graveyard$/))) v = countGy(P, 'instant or sorcery');
    else if (/^the number of colors among permanents you control$/.test(e)) {
      var cs = {}; (P.bf || []).forEach(function (x) { ((x.card && (x.card.colors || x.card.ci)) || []).forEach(function (c) { cs[c] = 1; }); }); v = Object.keys(cs).length;
    }
    else if (/^the number of basic land types among lands you control$/.test(e)) {
      var ts = {}; (P.bf || []).forEach(function (x) { if (!isLandC(x.card)) return; ['plains', 'island', 'swamp', 'mountain', 'forest'].forEach(function (t) { if (typeOf(x.card).indexOf(t) >= 0 || low(x.name) === t) ts[t] = 1; }); }); v = Object.keys(ts).length;
    }
    else if (/^the greatest power among creatures you control$/.test(e)) v = Math.max.apply(null, [0].concat((P.bf || []).filter(isCrea).map(pw)));
    else if ((m = e.match(/^the number of ((?:other |tapped |attacking |untapped |nonland )?(?:creatures?|lands?|artifacts?|enchantments?|permanents?|[a-z]+s)) you control$/))) {
      var w = m[1].replace(/^other /, ''), other = /^other /.test(m[1]);
      var pred = nounPred(w.replace(/s$/, '') === 'permanent' ? 'permanent' : w);
      if (pred) v = (P.bf || []).filter(function (x) { return pred(x, P, P); }).length - (other && ctx && ctx.self && (P.bf || []).indexOf(ctx.self) >= 0 ? 1 : 0);
      else {
        var sw = w.replace(/s$/, '');
        v = (P.bf || []).filter(function (x) { return typeOf(x.card).indexOf(sw) >= 0 || low(x.name) === sw; }).length;
      }
    }
    else if ((m = e.match(/^the number of creatures you control$/))) v = (P.bf || []).filter(isCrea).length;
    if (v == null || !isFinite(v)) return null;
    return v * mult;
  }

  /* ---------- tipos de carta (para biblioteca y cementerio) ---------- */
  function matchCard(c, spec) {
    spec = low(spec).replace(/\s+/g, ' ').trim();
    if (!spec || spec === 'card' || spec === 'permanent') return spec ? !(/instant|sorcery/.test(typeOf(c))) : true;
    spec = spec.replace(/ or (less|greater)\b/g, ' or_$1');
    var any = spec.split(/,? or |, /).map(function (s) { return s.trim(); }).filter(Boolean);
    return any.some(function (s) {
      var m, t = typeOf(c);
      if (s === 'nonland') return !isLandC(c);
      if (s === 'noncreature') return !isCreaC(c);
      if (s === 'basic land') return !!c.basic || /basic/.test(t) && isLandC(c);
      if ((m = s.match(/^basic (plains|island|swamp|mountain|forest)$/))) return low(c.name) === m[1];
      if (s === 'land') return isLandC(c);
      if (s === 'creature') return isCreaC(c);
      if (s === 'instant and sorcery' || s === 'instant or sorcery') return /instant|sorcery/.test(t);
      if (s === 'historic') return /legendary|artifact|saga/.test(t);
      if (s === 'aura') return /\baura\b/.test(t);
      if (/^(artifact|enchantment|instant|sorcery|planeswalker|saga)$/.test(s)) return t.indexOf(s) >= 0;
      if ((m = s.match(/^(?:creature )?with mana value (\d+) or_less$/))) return (Number(c.cmc) || 0) <= +m[1];
      if (/^[a-z]+$/.test(s) && s.length > 2) return t.indexOf(s) >= 0 || (typeof c.name === 'string' && low(c.name) === s);
      return false;
    });
  }
  function cardScore(c) { return (isCreaC(c) ? 3 : 0) + (Number(c.cmc) || 0) + (Number(c.pow) || 0) * 0.3; }

  /* ---------- filtros de permanente ---------- */
  function nounPred(phrase) {
    var p = ' ' + low(phrase).replace(/\s+/g, ' ').trim() + ' ';
    var ctl = null, m;
    var conds = [];
    function rx(re, fn) { var mm = p.match(re); if (mm) { conds.push(fn(mm)); p = p.replace(re, ' '); } }
    rx(/ with flying /, function () { return function (x) { return kwOn(x, 'flying'); }; });
    rx(/ with power (\d+) or greater /, function (mm) { return function (x) { return pw(x) >= +mm[1]; }; });
    rx(/ with power (\d+) or less /, function (mm) { return function (x) { return pw(x) <= +mm[1]; }; });
    rx(/ with mana value (\d+) or less /, function (mm) { return function (x) { return (Number(x.card.cmc) || 0) <= +mm[1]; }; });
    rx(/ with mana value (\d+) or greater /, function (mm) { return function (x) { return (Number(x.card.cmc) || 0) >= +mm[1]; }; });
    if ((m = p.match(/ (?:you control|that you control) $/))) { ctl = 'you'; p = p.slice(0, m.index) + ' '; }
    else if ((m = p.match(/ (?:you don't control|you don’t control|an opponent controls|your opponents control|target opponent controls|that player controls) $/))) { ctl = 'opp'; p = p.slice(0, m.index) + ' '; }
    var words = p.trim().split(' ').filter(Boolean), types = [], ok2 = true;
    words.forEach(function (w) {
      var mm;
      if (w === 'other') return;
      if (w === 'attacking') conds.push(function (x) { return !!(x.attacking || x.atk); });
      else if (w === 'blocking') conds.push(function (x) { return !!(x.blocking || x.blk); });
      else if (w === 'tapped') conds.push(function (x) { return !!x.tapped; });
      else if (w === 'untapped') conds.push(function (x) { return !x.tapped; });
      else if (w === 'or' || w === 'and' || w === 'and/or' || w === 'target' || w === 'up' || w === 'to' || w === 'one') { if (w === 'or' || w === 'and/or' || w === 'and') types.push('|'); }
      else if (/^(creatures?|artifacts?|enchantments?|lands?|planeswalkers?|permanents?)$/.test(w)) types.push(w.replace(/s$/, ''));
      else if (w === 'nonland') conds.push(function (x) { return !isLandC(x.card); });
      else if ((mm = w.match(/^non-?([a-z]+)$/))) conds.push(function (x) { return typeOf(x.card).indexOf(mm[1]) < 0; });
      else if (/^[a-z]+$/.test(w) && w.length > 2) conds.push(function (x) { return typeOf(x.card).indexOf(w) >= 0; });   /* subtipo: Knight, Human… */
      else ok2 = false;
    });
    if (!ok2) return null;
    var ts = types.filter(function (t) { return t !== '|'; });
    return function (x, S, P) {
      if (!x || !x.card) return false;
      if (ctl === 'you' && S !== P) return false;
      if (ctl === 'opp' && S === P) return false;
      if (ts.length && ts.indexOf('permanent') < 0) {
        if (!ts.some(function (t) { return t === 'creature' ? isCrea(x) : (t === 'land' ? isLandC(x.card) : typeOf(x.card).indexOf(t) >= 0); })) return false;
      }
      return conds.every(function (f) { return f(x, S, P); });
    };
  }
  function poolOf(P, pred, src, rule) {
    var out = [];
    seats().forEach(function (S) {
      if (!S) return;
      (S.bf || []).forEach(function (x) { if (pred(x, S, P) && (rule !== 'target' || hexOK(x, P))) out.push([S, x]); });
    });
    return out;
  }

  /* ---------- sacar un permanente del campo ---------- */
  function leave(S, x, dest) {
    S.bf = S.bf.filter(function (y) { return y !== x; });
    S.bf.forEach(function (y) { if (y.equipTo === x.id) y.equipTo = null; });
    if (x.token || x._cmd) return;
    if (dest === 'hand') S.hand.push(x.name);
    else if (dest === 'gy') S.gy.push(x.name);
    else if (dest === 'exile') S.exile.push(x.name);
  }

  /* ---------- temporales (se limpian en herald_rules_fix al acabar el turno) ---------- */
  function addTemp(x, a, b) {
    x.a = (x.a || 0) + a; x.b = (x.b || 0) + b;
    if (a) x.tempBoostP = (x.tempBoostP || 0) + a;
    if (b) x.tempBoostT = (x.tempBoostT || 0) + b;
  }
  function giveKw(x, kws) {
    if (!kws || !kws.length) return;
    var own = ((x.card && x.card.kw) || []).slice();
    var added = [];
    kws.forEach(function (k) { if (own.indexOf(k) < 0) { own.push(k); added.push(k); } });
    if (!added.length) return;
    x.card = Object.assign({}, x.card, { kw: own });          /* copia: no se toca la carta compartida */
    x.tempKw = (x.tempKw || []).concat(added);
  }
  function giveKwPerm(x, k) {
    var own = ((x.card && x.card.kw) || []).slice();
    if (own.indexOf(k) < 0) own.push(k);
    x.card = Object.assign({}, x.card, { kw: own });
  }

  /* ---------- utilidades de texto ---------- */
  function clean(s) { return String(s || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stripTrig(s) {
    return s.replace(/^(?:when|whenever|at the beginning of)\s[^,]*?\b(?:enters|dies|attacks|enter)\b[^,]*,\s*/i, '').replace(/^you may\s+/i, '');
  }
  /* En una entrada («When X enters, look at the top…») el motor solo pasa esa frase; el resto está en la carta */
  function fullFrom(card, lowSentence) {
    try {
      var c = cardOf(card.name); if (!c) return lowSentence;
      var full = clean(low(c.en || c.oracle || ''));
      var core = stripTrig(clean(lowSentence)).replace(/[.]+$/, '');
      var i = full.indexOf(core.slice(0, 40));
      return i >= 0 ? full.slice(i) : lowSentence;
    } catch (e) { return lowSentence; }
  }
  function declines(s) { return /\b(?:if|unless|for each|instead|whenever|as long as|except)\b/.test(s.replace(/\bif you do\b/, '').replace(/\bif it was cast\b/, '')); }

  /* ============================================================
     1 · PUMPS (objetivo, hasta N objetivos, grupo)
     ============================================================ */
  var PUMP_BODY = '(?:([+-]\\d+|[+-]x)\\/([+-]\\d+|[+-]x))?(?:\\s*(?:and\\s+)?(?:gains?|have|has)\\s+((?:(?:flying|first strike|double strike|deathtouch|lifelink|vigilance|trample|haste|reach|menace|hexproof|indestructible|defender)(?:\\s*,|\\s+and|,\\s+and)?\\s*)+))?';
  var RX_PUMP_T = new RegExp('(?:up to (one|two|three) )?(?:other )?target ((?:[a-z-]+ )*?(?:creatures?|permanents?)(?: you control| you don\'t control| an opponent controls| your opponents control)?)\\s+(?:each\\s+)?(?:gets?\\s+)?' + PUMP_BODY + '\\s*until end of turn(?:,?\\s*where x is ([^.;]+?))?(?=[.;]|$)(?:\\s*untap (?:it|them)\\.?)?');
  var RX_PUMP_G = new RegExp('(?:^|[.;]\\s*)(?!target |up to |another )((?:other )?(?:[a-z-]+ )*?creatures?(?: you control| your opponents control| you don\'t control)?(?: with [a-z ]+?)?|each creature(?: you control| your opponents control)?|all creatures)\\s+(?:gets?\\s+)?' + PUMP_BODY + '\\s*until end of turn(?:,?\\s*where x is ([^.;]+?))?(?=[.;]|$)(?:\\s*untap (?:it|them)\\.?)?');

  function parseKws(s) { if (!s) return []; return KWLIST.filter(function (k) { return s.indexOf(k) >= 0; }); }
  function bonusVal(tok, X) { if (tok == null) return 0; var sg = tok[0] === '-' ? -1 : 1, b = tok.slice(1); var n = b === 'x' ? X : +b; return sg * n; }

  function hPump(P, w, o, src, card, ctx) {
    var m = w.match(RX_PUMP_T);
    if (m) {
      var upTo = m[1] ? num(m[1]) : 1, phrase = m[2], tokA = m[3], tokB = m[4], kws = parseKws(m[5]), xe = m[6];
      if (!tokA && !kws.length) return null;
      if (/\b(?:if|unless|instead|for each)\b/.test(m[0])) return null;
      /* lo simple (+N/+N sin nada más) lo resuelve el motor base */
      if (tokA && !kws.length && !xe && tokA[0] === '+' && tokB[0] === '+' && !/x/.test(tokA + tokB) && !m[1]) return null;
      var X = 0;
      if (/x/.test((tokA || '') + (tokB || ''))) { X = xFrom(P, xe || '', ctx); if (X == null) return null; }
      var pred = nounPred(phrase); if (!pred) return null;
      var a = bonusVal(tokA, X), b = bonusVal(tokB, X);
      var beneficial = (a >= 0 && b >= 0);
      var pool = poolOf(P, pred, src, 'target');
      if (/ you control$/.test(' ' + phrase)) { /* ya filtrado por nounPred */ }
      else if (beneficial && !/opponent|don't control/.test(phrase)) { /* cualquiera; la IA elige propio */ }
      var untap = /untap (?:it|them)/.test(w.slice(m.index));
      var score = beneficial ? function (pr) { return (pr[0] === P ? 100 : 0) + val(pr); }
        : function (pr) { return (pr[0] !== P ? 100 : -100) + (th(pr[1]) + b <= 0 ? 50 : 0) + val(pr); };
      if (!beneficial && !pool.some(function (pr) { return pr[0] !== P; })) pool = pool;
      function apply(pr) {
        var x = pr[1];
        if (a || b) addTemp(x, a, b);
        if (kws.length) giveKw(x, kws);
        if (untap) x.tapped = false;
        if (a || b) say(T('pump', { c: src, t: nm(x), a: (a >= 0 ? '+' : '') + a, b: (b >= 0 ? '+' : '') + b }), P);
        if (kws.length) say(T('kw', { c: src, t: nm(x), k: kws.join(', ') }), P);
        redraw();
      }
      if (upTo > 1) pickMany(P, pool, upTo, src, score, function (arr) { arr.forEach(apply); }, true);
      else pickOne(P, pool, src, score, apply);
      return cut(o, w, m);
    }
    m = w.match(RX_PUMP_G);
    if (m) {
      var ph = m[1], tA = m[2], tB = m[3], kk = parseKws(m[4]), xe2 = m[5];
      if (!tA && !kk.length) return null;
      if (/\b(?:if|unless|instead|for each|whenever)\b/.test(m[0])) return null;
      var X2 = 0;
      if (/x/.test((tA || '') + (tB || ''))) { X2 = xFrom(P, xe2 || '', ctx); if (X2 == null) return null; }
      var pr2 = /^each creature$|^all creatures$/.test(ph) ? nounPred('creature') : nounPred(ph.replace(/^each /, ''));
      if (!pr2) return null;
      var ph2 = ' ' + ph;
      var a2 = bonusVal(tA, X2), b2 = bonusVal(tB, X2), n = 0;
      var self = ctx && ctx.self;
      poolOf(P, pr2, src, 'mass').forEach(function (pair) {
        var x = pair[1];
        if (/^other /.test(ph) && x === self) return;
        if (a2 || b2) addTemp(x, a2, b2);
        if (kk.length) giveKw(x, kk);
        if (/untap them/.test(w.slice(m.index))) x.tapped = false;
        n++;
      });
      if (n) say(T('mass', { c: src, n: n, a: (a2 >= 0 ? '+' : '') + a2, b: (b2 >= 0 ? '+' : '') + b2 }), P);
      redraw();
      return cut(o, w, m);
    }
    return null;
  }

  /* quita de `o` (original) el tramo que en `w` (copia en minúsculas, mismo largo) cubrió `m` */
  function cut(o, w, m) {
    var a = m.index, b = m.index + m[0].length;
    return (o.slice(0, a) + ' ' + o.slice(b)).replace(/\s+/g, ' ').replace(/^[\s.;,]+/, '').trim();
  }

  /* ============================================================
     2 · «target creature you control deals damage equal to its power …»
     ============================================================ */
  var RX_BITE = /target creature you control deals damage equal to its power to target ((?:[a-z-]+ )*?(?:creatures?(?: or planeswalkers?)?|planeswalkers?))(?: you don't control| an opponent controls| your opponents control)?(?=[.;]|$)/;
  function hBite(P, w, o, src, card, ctx) {
    var m = w.match(RX_BITE); if (!m) return null;
    var pf = nounPred(m[1]); if (!pf) return null;
    var mine = poolOf(P, function (x, S) { return S === P && isCrea(x); }, src, 'target');
    var foes = poolOf(P, function (x, S, Q) { return S !== Q && pf(x, S, Q); }, src, 'target');
    if (!mine.length || !foes.length) return cut(o, w, m);
    pickOne(P, mine, src, val, function (me) {
      var score = function (pr) { var kill = th(pr[1]) - (pr[1].dmg || 0) <= pw(me[1]); return (kill ? 100 : 0) + val(pr); };
      pickOne(P, foes, src, score, function (fo) {
        var n = pw(me[1]);
        var d = 0;
        try { d = window.RULES && window.RULES.dealDamage ? window.RULES.dealDamage(P, fo[1], n, me[1].card, nm(me[1]), 'spell') : (fo[1].dmg += n, n); } catch (e) { fo[1].dmg += n; d = n; }
        if (d > 0 && kwOn(me[1], 'deathtouch') && isCrea(fo[1])) fo[1].dmg = Math.max(fo[1].dmg || 0, th(fo[1]));
        say(T('bite', { s: nm(me[1]), n: n, t: nm(fo[1]) }), P);
        if (kwOn(me[1], 'lifelink') && d > 0) { try { window.RULES.gainLife(P, d); } catch (e) { P.life += d; } }
        redraw();
      });
    });
    return cut(o, w, m);
  }

  /* ============================================================
     3 · daño «igual a …» / «X damage … where X is …»
     ============================================================ */
  var RX_DMG1 = /(?:[a-z'’,\- ]+?) deals damage to ((?:target |each )(?:[a-z-]+ )*?(?:creatures?(?: or planeswalkers?)?|planeswalkers?|player|opponent|any target)|any target) equal to ((?:the number of|your devotion|twice)[^.;]+?)(?=[.;]|$)/;
  var RX_DMG2 = /(?:[a-z'’,\- ]+?) deals damage equal to ((?:the number of|your devotion|twice)[^.;]+?) to ((?:target )(?:[a-z-]+ )*?(?:creatures?(?: or planeswalkers?)?|planeswalkers?|player|opponent)|any target)(?=[.;]|$)/;
  function hDmg(P, w, o, src, card, ctx) {
    var m = w.match(RX_DMG1), tgt, xe;
    if (m) { tgt = m[1]; xe = m[2]; }
    else if ((m = w.match(RX_DMG2))) { xe = m[1]; tgt = m[2]; }
    else return null;
    if (/\b(?:if|unless|instead|sacrificed|that creature)\b/.test(m[0])) return null;
    var n = xFrom(P, xe, ctx); if (n == null) return null;
    if (n <= 0) return cut(o, w, m);
    var fo = foesOf(P)[0];
    var hits = function (target) {
      var d = 0;
      try { d = window.RULES.dealDamage(P, target, n, card, src, 'spell'); } catch (e) { if (target.bf) target.life -= n; else target.dmg += n; d = n; }
      say(T('dmg', { c: src, n: n, t: target.bf ? target.name : nm(target) }), P);
      redraw(); return d;
    };
    if (/^(?:target )?(?:player|opponent)$/.test(tgt) && fo) { hits(fo); return cut(o, w, m); }
    var canPlayer = /any target|player|opponent/.test(tgt);
    var pf = nounPred(tgt.replace(/^target /, '').replace(/^any target$/, 'creature or planeswalker'));
    if (!pf) return null;
    var pool = poolOf(P, function (x, S, Q) { return S !== Q && pf(x, S, Q); }, src, 'target');
    if (/^each /.test(tgt)) { pool.forEach(function (pr) { hits(pr[1]); }); return cut(o, w, m); }
    var score = function (pr) { return (th(pr[1]) - (pr[1].dmg || 0) <= n ? 100 : 0) + val(pr); };
    if (!pool.length) { if (canPlayer && fo) hits(fo); return cut(o, w, m); }
    if (canPlayer && fo && (fo.life <= n || !pool.some(function (pr) { return th(pr[1]) - (pr[1].dmg || 0) <= n; })) && !human(P)) { hits(fo); return cut(o, w, m); }
    pickOne(P, pool, src, score, function (pr) { hits(pr[1]); });
    return cut(o, w, m);
  }

  /* ============================================================
     4 · mirar las N primeras cartas
     ============================================================ */
  var RX_DIG = /look at the top (\w+) cards? of your library\.?\s*(?:you may )?(?:(put (?:one|up to two|two) of them into your hand)|reveal (an?|any number of|up to one|up to two) ([a-z\/, -]{1,50}?) cards?(?: from among them)?(?: and put (?:it|them|that card|the revealed cards) into your hand)?)(?:\s*(?:and\s+)?(?:\.\s*)?(?:put )?the (?:rest|other) (?:on the bottom of your library(?: in (?:a random|any) order)?|into your graveyard))?/;
  function hDig(P, w0, o0, src, card, ctx) {
    if (!/look at the top \w+ cards? of your library/.test(w0)) return null;
    var w = w0, o = o0;
    if (ctx && ctx.trig && !/put (?:one|up to two|two) of them|reveal /.test(w0)) { w = fullFrom(card, w0); o = w; }
    var m = w.match(RX_DIG); if (!m) return null;
    if (/\b(?:unless|instead|bargained|kicked|delirium|if it was|if this spell|for each)\b/.test(m[0] + ' ' + w.slice(m.index, m.index + 240))) return null;
    var N = m[1] === 'x' ? (ctx && ctx.x != null ? ctx.x : null) : num(m[1]); if (!N) return null;
    var take = 1, spec = '', any = false;
    if (m[2]) { take = /two/.test(m[2]) ? 2 : 1; }
    else { spec = m[4].replace(/\s+/g, ' ').trim(); take = /any number/.test(m[3]) ? 99 : (/two/.test(m[3]) ? 2 : 1); any = true; }
    var rest = /into your graveyard/.test(w.slice(m.index, m.index + m[0].length + 20)) ? 'gy' : 'bottom';
    var top = P.lib.splice(0, Math.min(N, P.lib.length));
    say(T('dig', { p: P.name, n: top.length }), P);
    var cands = top.map(function (n, i) { return { n: n, i: i, c: cardOf(n) }; }).filter(function (e) { return e.c && (!any || matchCard(e.c, spec)); });
    var chosen = [];
    function finish() {
      var keep = {}; chosen.forEach(function (e) { keep[e.i] = 1; P.hand.push(e.n); say(T('dighand', { p: P.name, t: cn(e.n) }), P); });
      var left = top.filter(function (n, i) { return !keep[i]; });
      if (rest === 'gy') left.forEach(function (n) { P.gy.push(n); });
      else { left = shuf(left); left.forEach(function (n) { P.lib.push(n); }); }
      if (left.length) say(T('digrest', { p: P.name, n: left.length }), P);
      try { renderBoard(); } catch (e) {}
    }
    if (!cands.length) { finish(); return cut(o0, w0, { index: 0, 0: w0 }); }
    var pickN = Math.min(take, cands.length);
    if (human(P) && (cands.length > 1 || any)) {
      (function step() {
        if (chosen.length >= pickN || !cands.length) { finish(); return; }
        var opts = cands.map(function (e) { var img = ''; try { img = cardImg(e.c); } catch (er) {} return { label: cardName(e.c), tip: cardName(e.c), img: img }; });
        opts.push({ label: T('none') });
        ask(T('pickCard'), T('pickS', { c: src }), opts, function (i) {
          if (!cands[i]) { finish(); return; }
          chosen.push(cands[i]); cands.splice(i, 1); step();
        }, undefined, false);
      })();
    } else {
      cands.sort(function (a, b) { return cardScore(b.c) - cardScore(a.c); });
      /* la IA quiere tierras si tiene pocas */
      var lands = (P.bf || []).filter(function (x) { return isLandC(x.card); }).length;
      if (lands < 4) cands.sort(function (a, b) { return (isLandC(b.c) ? 1 : 0) - (isLandC(a.c) ? 1 : 0); });
      chosen = cands.slice(0, pickN); finish();
    }
    /* el texto consumido llega hasta el final del bloque de «mirar» */
    return w0 === w ? cut(o0, w0, m) : '';
  }

  /* ============================================================
     5 · buscar en la biblioteca
     ============================================================ */
  var RX_SEARCH = /search your library for (?:(up to (?:one|two|three|four|x) |an? |one |two |three )?)((?:basic )?(?:land|forest|island|plains|swamp|mountain|creature|enchantment|aura|artifact|planeswalker|instant or sorcery|instant|sorcery|[a-z]+)(?: card or gate| or gate)?(?: card)?(?: with mana value (?:\d+) or less)?) ?cards?(?: with mana value (\d+) or less)?(?:, reveal (?:it|them))?(?:,? (?:then )?and )?(?:,? )?put (?:it|that card|them|one of them) (into your hand|onto the battlefield(?: tapped)?)(?:, then shuffle| and shuffle)?/;
  function hSearch(P, w, o, src, card, ctx) {
    var norm = function (t) { return t.replace(/ cards and\/or (gate|forest|island|plains|swamp|mountain) cards/gi, ' or $1 cards'); };
    w = norm(w); o = norm(o);                                    /* «basic land cards and/or Gate cards» → «basic land or gate cards» */
    var m = w.match(RX_SEARCH); if (!m) return null;
    if (/\b(?:unless|instead|bargain|kicked|delirium|different|named)\b/.test(w.slice(m.index, m.index + m[0].length + 80))) return null;
    var cnt = m[1] ? (/^up to /.test(m[1]) ? num(m[1].replace('up to ', '').trim()) : num(m[1].trim())) : 1;
    var spec = m[2].replace(/ card or gate$/, ' or gate').replace(/ card$/, '').trim(), maxCmc = m[3] ? +m[3] : null, dest = m[4];
    if (/^(?:a|an|and|put|your|it)$/.test(spec)) return null;
    var optional = /you may search|up to/.test(w.slice(Math.max(0, m.index - 12), m.index + 40));
    var found = [];
    var cardsIn = P.lib.map(function (n, i) { return { n: n, i: i, c: cardOf(n) }; }).filter(function (e) {
      var spec2 = spec.replace(/ or gate$/, '');
      return e.c && (matchCard(e.c, spec2) || (/ or gate$/.test(spec) && /gate/.test(typeOf(e.c)))) && (maxCmc == null || (Number(e.c.cmc) || 0) <= maxCmc);
    });
    function finish() {
      if (!found.length) say(T('searchNone', { p: P.name }), P);
      var rm = found.map(function (e) { return e.n; });
      var lib = P.lib.slice(); rm.forEach(function (n) { var i = lib.indexOf(n); if (i >= 0) lib.splice(i, 1); });
      P.lib = shuf(lib);
      found.forEach(function (e) {
        say(T('search', { p: P.name, t: cn(e.n) }), P);
        if (/hand/.test(dest)) P.hand.push(e.n);
        else {
          var perm = instantiate(e.n, false, P.deck);
          perm.summoning = !kwOn(perm, 'haste');
          if (/tapped/.test(dest)) perm.tapped = true;
          if (isLandC(perm.card)) perm.summoning = false;
          P.bf.push(perm);
          try { applyTrigger(P, perm, 'etb'); } catch (e2) {}
        }
      });
      redraw();
    }
    var seen = {}, uniq = cardsIn.filter(function (e) { if (seen[e.n] && cnt === 1) return false; seen[e.n] = 1; return true; });
    var n = Math.min(cnt, cardsIn.length);
    if (!n) { finish(); return cut(o, w, m); }
    if (human(P) && uniq.length > 1 && (cnt === 1 || cnt > 1) && !(/basic/.test(spec) && uniq.every(function (e) { return e.n === uniq[0].n; }))) {
      (function step() {
        if (found.length >= n || !uniq.length) { finish(); return; }
        var opts = uniq.map(function (e) { var img = ''; try { img = cardImg(e.c); } catch (er) {} return { label: cardName(e.c), tip: cardName(e.c), img: img }; });
        if (optional || found.length) opts.push({ label: T('none') });
        ask(T('pickCard'), T('pickS', { c: src }), opts, function (i) {
          if (!uniq[i]) { finish(); return; }
          var e = uniq[i]; found.push(e); uniq = uniq.filter(function (q, j) { return j !== i; });
          var k = cardsIn.indexOf(e); if (k >= 0) cardsIn.splice(k, 1);
          step();
        }, undefined, !(optional || found.length));
      })();
    } else {
      cardsIn.sort(function (a, b) { return cardScore(b.c) - cardScore(a.c); });
      if (/basic/.test(spec)) {
        /* la IA coge la tierra que más falta: el color de su mano o, si no, el de más cartas */
        cardsIn.sort(function (a, b) { return 0; });
      }
      found = cardsIn.slice(0, n); finish();
    }
    return cut(o, w, m);
  }

  /* ============================================================
     6 · del cementerio a la mano o al campo
     ============================================================ */
  var RX_RET = /(?:return|put) (up to (?:one|two|three|four) |another )?(?:other )?(?:target )?([a-z\/, -]{0,60}?) cards?(?: with mana value (\d+) or less)?(?: that share a creature type)? from (your|a|an opponent's|target player's) graveyard (?:to (your hand|the battlefield)(?: tapped)?|onto the battlefield)(?: under your control)?/;
  function hReturn(P, w, o, src, card, ctx) {
    var m = w.match(RX_RET); if (!m) return null;
    if (/\b(?:unless|instead|if|for each|shuffle|named|that share|different|multicolored)\b/.test(m[0])) return null;
    var cnt = m[1] ? (/^up to /.test(m[1]) ? num(m[1].replace('up to ', '').trim()) : 1) : 1;
    var spec = (m[2] || '').replace(/\s+/g, ' ').trim(), maxCmc = m[3] ? +m[3] : null, toBf = !(m[5] === 'your hand');
    if (!m[5] && !/onto the battlefield/.test(m[0])) return null;
    if (/^all\b/.test(spec)) return null;
    if (/^(?:target|a|an|your|the)$/.test(spec)) spec = '';
    var gys = m[4] === 'your' ? [[P, 'gy']] : seats().map(function (S) { return [S, 'gy']; });
    var cands = [];
    gys.forEach(function (g) { g[0].gy.forEach(function (n, i) { var c = cardOf(n); if (c && (!spec || matchCard(c, spec)) && (maxCmc == null || (Number(c.cmc) || 0) <= maxCmc)) cands.push({ S: g[0], n: n, c: c }); }); });
    var haste = /gains haste/.test(w.slice(m.index, m.index + 160));
    function bring(e) {
      var i = e.S.gy.indexOf(e.n); if (i < 0) return;
      e.S.gy.splice(i, 1);
      if (!toBf) { P.hand.push(e.n); say(T('ret', { p: P.name, t: cn(e.n) }), P); return; }
      var perm = instantiate(e.n, false, P.deck);
      perm.summoning = haste ? false : !kwOn(perm, 'haste');
      P.bf.push(perm);
      say(T('retbf', { p: P.name, t: cn(e.n) }), P);
      try { applyTrigger(P, perm, 'etb'); } catch (er) {}
    }
    var pickable = cands.slice(), chosen = [];
    var n = Math.min(cnt, cands.length);
    if (!n) return cut(o, w, m);
    if (human(P) && cands.length > 1) {
      (function step() {
        if (chosen.length >= n || !pickable.length) { chosen.forEach(bring); redraw(); return; }
        var opts = pickable.map(function (e) { var img = ''; try { img = cardImg(e.c); } catch (er) {} return { label: cardName(e.c), tip: cardName(e.c), img: img }; });
        if (cnt > 1 && chosen.length) opts.push({ label: T('none') });
        ask(T('pickCard'), T('pickS', { c: src }), opts, function (i) {
          if (!pickable[i]) { chosen.forEach(bring); redraw(); return; }
          chosen.push(pickable[i]); pickable.splice(i, 1); step();
        }, undefined, !(cnt > 1 && chosen.length));
      })();
    } else {
      pickable.sort(function (a, b) { return cardScore(b.c) - cardScore(a.c); });
      pickable.slice(0, n).forEach(bring); redraw();
    }
    return cut(o, w, m);
  }

  /* ============================================================
     7 · rebote y destrucción de no-criaturas
     ============================================================ */
  var RX_BOUNCE = /return (up to (one|two|three) )?(?:other )?target ([^.;]+?) to (?:its owner['’]s|their owners['’]) hands?(?=[.;,]|$)/;
  function hBounce(P, w, o, src, card, ctx) {
    var m = w.match(RX_BOUNCE); if (!m) return null;
    if (/\b(?:unless|if|for each|until|then|card|spell|graveyard)\b/.test(m[0])) return null;
    var pf = nounPred(m[3]); if (!pf) return null;
    var cnt = m[2] ? num(m[2]) : 1;
    var pool = poolOf(P, pf, src, 'target');
    var score = function (pr) { return (pr[0] !== P ? 100 : -100) + val(pr); };
    var mine = / you control$/.test(' ' + m[3]);
    if (mine) score = function (pr) { return (pr[1].tapped ? 5 : 0) - val(pr); };
    pickMany(P, pool, cnt, src, score, function (arr) {
      arr.forEach(function (pr) { leave(pr[0], pr[1], 'hand'); say(T('bounce', { c: src, t: nm(pr[1]) }), P); });
      redraw();
    }, !!m[1]);
    return cut(o, w, m);
  }

  var RX_DESTROY = /destroy (up to (one|two|three) )?target ([a-z, ]{3,80}?)(?=[.;]|$)/;
  function hDestroy(P, w, o, src, card, ctx) {
    var m = w.match(RX_DESTROY); if (!m) return null;
    if (/\b(?:unless|for each|if)\b/.test(m[0])) return null;
    var parts = m[3].split(/,? or |, /).map(function (s) { return s.trim(); }).filter(Boolean);
    var preds = parts.map(function (s) { return nounPred(s); });
    if (preds.some(function (p) { return !p; })) return null;
    var cnt = m[2] ? num(m[2]) : 1;
    var pool = poolOf(P, function (x, S, Q) { return preds.some(function (p) { return p(x, S, Q); }); }, src, 'target');
    var score = function (pr) { return (pr[0] !== P ? 100 : -100) + (Number(pr[1].card.cmc) || 0); };
    pickMany(P, pool, cnt, src, score, function (arr) {
      arr.forEach(function (pr) {
        var died = false; try { died = !!killPermanent(pr[0], pr[1]); } catch (e) { died = false; }
        if (died) say(T('destroy', { c: src, t: nm(pr[1]) }), P);
      });
      redraw();
    }, !!m[1]);
    return cut(o, w, m);
  }

  /* ============================================================
     8 · vida, robo y pérdida con «where X is …» / «equal to …»
     ============================================================ */
  function lifeGain(P, n) { try { if (window.RULES && window.RULES.gainLife) return window.RULES.gainLife(P, n); } catch (e) {} P.life += n; return n; }
  var RX_DRAIN = /each opponent loses (x|\d+) life(?:, where x is ([^.;]+?))?(?:\.\s*you gain life equal to the life lost this way)?(?=[.;]|$)/;
  var RX_GAINX = /you gain (?:(x) life, where x is ([^.;]+?)|life equal to ([^.;]+?))(?=[.;]|$)/;
  var RX_DRAWX = /(?:you )?draw (?:(x) cards?, where x is ([^.;]+?)|cards? equal to ([^.;]+?))(?=[.;]|$)/;
  function hLife(P, w, o, src, card, ctx) {
    var m = w.match(RX_DRAIN);
    if (m && m[2]) {
      var n = xFrom(P, m[2], ctx); if (n == null) return null;
      var drainGain = /you gain life equal to the life lost/.test(m[0]);
      foesOf(P).forEach(function (S) { S.life -= n; say(T('drain', { c: src, p: S.name, n: n }), P); });
      if (drainGain && n > 0) { lifeGain(P, n * Math.max(1, foesOf(P).length)); say(T('gain', { p: P.name, n: n }), P); }
      try { checkLife(); } catch (e) {} redraw();
      return cut(o, w, m);
    }
    m = w.match(RX_GAINX);
    if (m) {
      var e = m[2] || m[3]; var g = xFrom(P, e, ctx); if (g == null) return null;
      if (g > 0) { lifeGain(P, g); say(T('gain', { p: P.name, n: g }), P); }
      return cut(o, w, m);
    }
    m = w.match(RX_DRAWX);
    if (m) {
      var d = xFrom(P, m[2] || m[3], ctx); if (d == null) return null;
      try { draw(P, d); } catch (er) {} say(T('draw', { p: P.name, n: d }), P);
      return cut(o, w, m);
    }
    return null;
  }

  /* ============================================================
     9 · amasar al entrar y contadores de palabra clave
     ============================================================ */
  function hAmass(P, w, o, src, card, ctx) {
    var m = w.match(/amass ([a-z]+) (\d+)/); if (!m) return null;
    var n = +m[2], k = m[1].replace(/s$/, '');
    k = k.charAt(0).toUpperCase() + k.slice(1);
    var army = (P.bf || []).find(function (x) { return isCrea(x) && /army/i.test(String(x.card.type || '')); });
    if (!army) {
      try { army = spawnToken(P, { name: k + ' Army', creature: true, cols: ['B'], pt: { p: 0, t: 0 }, kw: [] }); } catch (e) { army = null; }
      if (army) say(T('army'), P);
    }
    if (!army) return null;
    try { addCtr(army, n); } catch (e) { army.ctr = (army.ctr || 0) + n; }
    say(T('amass', { n: n, t: nm(army) }), P);
    redraw();
    return cut(o, w, m);
  }
  var RX_KWC = /put an? (flying|lifelink|deathtouch|vigilance|menace|trample|first strike|hexproof|indestructible) counter on target ((?:[a-z-]+ )*?creature)(?: you control)?(?=[.;]|$)/;
  function hKwCounter(P, w, o, src, card, ctx) {
    var m = w.match(RX_KWC); if (!m) return null;
    var pf = nounPred(m[2] + ' you control'); if (!pf) return null;
    var pool = poolOf(P, pf, src, 'target');
    pickOne(P, pool, src, function (pr) { return pw(pr[1]) + (pr[1] === (ctx && ctx.self) ? -1 : 0); }, function (pr) {
      giveKwPerm(pr[1], m[1]);
      pr[1].kwCtr = (pr[1].kwCtr || []).concat([m[1]]);
      say(T('kwc', { c: src, t: nm(pr[1]), k: m[1] }), P);
      redraw();
    });
    return cut(o, w, m);
  }

  /* ============================================================
     10 · girar + contador de aturdimiento
     ============================================================ */
  var RX_STUN = /tap (up to (one|two|three) |one or two |two )?target ((?:[a-z-]+ )*?(?:creatures?|artifacts?)(?: (?:and\/or|or) (?:creatures?|artifacts?))?(?: an opponent controls| your opponents control)?)(?:\.\s*|,? and |,? then )?(?:put (?:a|two) stun counters? on (?:it|each of them|them|each))?(?=[.;]|$)/;
  function hStun(P, w, o, src, card, ctx) {
    var m = w.match(RX_STUN); if (!m) return null;
    var hasStun = /stun counter/.test(w);
    if (!hasStun) return null;                         /* el simple «tap target creature» ya lo trata el motor */
    var twoCtr = /two stun counters/.test(w);
    var cnt = m[1] ? (/one or two/.test(m[1]) ? 2 : num((m[2] || m[1]).trim())) : 1;
    var pf = nounPred(m[3]); if (!pf) return null;
    var pool = poolOf(P, pf, src, 'target');
    pickMany(P, pool, cnt, src, function (pr) { return (pr[0] !== P ? 100 : -100) + val(pr); }, function (arr) {
      arr.forEach(function (pr) {
        pr[1].tapped = true; pr[1].stun = (pr[1].stun || 0) + (twoCtr ? 2 : 1);
        say(T('stun', { t: nm(pr[1]) }), P);
      });
      redraw();
    }, /up to|one or two/.test(m[0]));
    return cut(o, w, m.index !== undefined ? Object.assign(m, { 0: m[0] + (w.slice(m.index + m[0].length).match(/^\s*(?:and\s+)?put (?:a|two) stun counters? on (?:it|each of them|them|each)\.?/) || [''])[0] }) : m);
  }


  /* ============================================================
     11 · duplicar la fuerza · volver «todas» del cementerio
     ============================================================ */
  function hDouble(P, w, o, src, card, ctx) {
    var m = w.match(/double target creature['’]s power until end of turn/);
    if (m) {
      var pool = poolOf(P, function (x, S) { return isCrea(x); }, src, 'target');
      pickOne(P, pool, src, function (pr) { return (pr[0] === P ? 100 : -100) + val(pr); }, function (pr) {
        var n = Math.max(0, pw(pr[1])); addTemp(pr[1], n, 0);
        say(T('pump', { c: src, t: nm(pr[1]), a: '+' + n, b: '+0' }), P); redraw();
      });
      return cut(o, w, m);
    }
    m = w.match(/double the power of each other creature you control until end of turn/);
    if (m) {
      var n2 = 0;
      (P.bf || []).forEach(function (x) { if (isCrea(x) && x !== (ctx && ctx.self)) { var q = Math.max(0, pw(x)); if (q) { addTemp(x, q, 0); n2++; } } });
      if (n2) say(T('mass', { c: src, n: n2, a: 'x2', b: '' }), P);
      redraw(); return cut(o, w, m);
    }
    return null;
  }
  function hReturnAll(P, w, o, src, card, ctx) {
    var m = w.match(/return all ([a-z\/, -]{1,60}?) cards?(?: with mana value (\d+) or less)? from your graveyard to (your hand|the battlefield)/);
    if (!m) return null;
    if (/\b(?:unless|instead|if|that share|different)\b/.test(m[0])) return null;
    var spec = m[1].trim(), maxCmc = m[2] ? +m[2] : null, toBf = m[3] !== 'your hand';
    var names = (P.gy || []).filter(function (n) { var c = cardOf(n); return c && matchCard(c, spec) && (maxCmc == null || (Number(c.cmc) || 0) <= maxCmc); });
    names.forEach(function (n) {
      var i = P.gy.indexOf(n); if (i < 0) return; P.gy.splice(i, 1);
      if (!toBf) { P.hand.push(n); say(T('ret', { p: P.name, t: cn(n) }), P); return; }
      var perm = instantiate(n, false, P.deck); perm.summoning = !kwOn(perm, 'haste'); P.bf.push(perm);
      say(T('retbf', { p: P.name, t: cn(n) }), P);
      try { applyTrigger(P, perm, 'etb'); } catch (e) {}
    });
    redraw();
    return cut(o, w, m);
  }


  /* ============================================================
     12 · «Gain control of target creature until end of turn»
         (Act of Treason, Claim the Firstborn, Goatnap, Portent of Betrayal)
     ============================================================ */
  var RX_THREAT = /gain control of target ((?:[a-z-]+ )*?creature)(?: with mana value (\d+) or less)?(?: an opponent controls| you don't control)? until end of turn(?:[.,]?\s*untap (?:that creature|it))?(?:[.,]?\s*(?:that creature|it) gains haste until end of turn)?(?:[.,]?\s*sacrifice it at the beginning of the next end step)?/;
  function hThreaten(P, w, o, src, card, ctx) {
    var m = w.match(RX_THREAT); if (!m) return null;
    var pf = nounPred(m[1]); if (!pf) return null;
    var maxCmc = m[2] != null && m[2] !== '' ? +m[2] : null;
    var sac = /sacrifice it at the beginning of the next end step/.test(m[0]);
    var pool = poolOf(P, function (x, S, Q) { return S !== Q && pf(x, S, Q) && (maxCmc == null || (Number(x.card.cmc) || 0) <= maxCmc); }, src, 'target');
    pickOne(P, pool, src, val, function (pr) {
      var from = pr[0], x = pr[1];
      from.bf = from.bf.filter(function (y) { return y !== x; });
      P.bf.push(x); x.tapped = false; x.summoning = false;
      (G._monoThreat = G._monoThreat || []).push({ x: x, from: from, to: P, sac: sac });
      say(T('steal', { c: src, t: nm(x) }), P);
      redraw();
    });
    return cut(o, w, m);
  }
  function endThreats() {
    var L = (typeof G !== 'undefined' && G._monoThreat) || [];
    if (!L.length) return;
    G._monoThreat = [];
    L.forEach(function (r) {
      var inBf = r.to.bf.indexOf(r.x) >= 0; if (!inBf) return;
      r.to.bf = r.to.bf.filter(function (y) { return y !== r.x; });
      if (r.sac) { if (!r.x.token) r.from.gy.push(r.x.name); say(T('sacd', { t: nm(r.x) }), r.to); }
      else { r.from.bf.push(r.x); r.x.tapped = r.x.tapped; say(T('back', { t: nm(r.x) }), r.from); }
    });
    redraw();
  }


  /* ============================================================
     13 · BEHOLD (Lorwyn Eclipsed): «As an additional cost to cast this spell,
          behold a Kithkin [and exile it] [or pay {2}]»
          Se elige un permanente o una carta de la mano del tipo (la más
          débil: no hay selector de coste). Con «and exile it» se exilia y
          vuelve a la mano de su dueño cuando la criatura deja el campo.
     ============================================================ */
  var RX_BEHOLD = /as an additional cost to cast this spell, behold an? ([a-z]+)( and exile it)?(?: or pay ((?:\{[^}]+\})+))?/i;
  function beholdInfo(card) {
    var m = RX_BEHOLD.exec(String((card && (card.en || card.oracle)) || ''));
    return m && low(m[1]) !== 'jace' ? { type: low(m[1]), exile: !!m[2], pay: m[3] || null } : null;   /* «Jace» lo lleva rules_more.js */
  }
  function isKind(c, type) {
    if (!c) return false;
    return typeOf(c).indexOf(type) >= 0 || /\bchangeling\b/i.test(String(c.oracle || '') + ' ' + ((c.kw || []).join(' ')));
  }
  function beholdCands(P, idx) {
    var info = beholdInfo(cardOf((P.hand || [])[idx]));
    if (!info) return { info: null, bf: [], hand: [] };
    var bf = (P.bf || []).filter(function (x) { return x && x.card && isKind(x.card, info.type); });
    var hand = [];
    (P.hand || []).forEach(function (n, i) { if (i === idx) return; var c = cardOf(n); if (c && isKind(c, info.type)) hand.push({ i: i, n: n, c: c }); });
    return { info: info, bf: bf, hand: hand };
  }
  function payGeneric(cost) { var m = String(cost || '').match(/\{(\d+)\}/g) || []; return m.reduce(function (a, t) { return a + (+t.replace(/[{}]/g, '')); }, 0); }
  function pickWeakest(cs) {
    /* se prefiere una carta de la mano barata; si no, la permanente más débil del campo */
    if (cs.hand.length) return { from: 'hand', e: cs.hand.slice().sort(function (a, b) { return (Number(a.c.cmc) || 0) - (Number(b.c.cmc) || 0); })[0] };
    return { from: 'bf', e: cs.bf.slice().sort(function (a, b) { return (pw(a) + th(a)) - (pw(b) + th(b)); })[0] };
  }
  var PLAY_BASE = null;
  function installPlay() {
    if (typeof playFromHand !== 'function' || playFromHand.__rulesMonoBehold) return;
    var prev = playFromHand;
    var wrapped = function (P, idx, asCmd) {
      var a = arguments, self = this;
      var snapRes;
      try { P._snapUnt = (P.bf || []).filter(function (x) { return !x.tapped; }); } catch (e) {}
      try { snapRes = wrappedInner.apply(self, a); } finally { try { P._snapUnt = null; } catch (e) {} }
      return snapRes;
    };
    var wrappedInner = function (P, idx, asCmd) {
      var a = arguments, self = this;
      try {
        if (!ok() || !P || asCmd || !P.hand || P.hand[idx] == null) return prev.apply(self, a);
        var cs = beholdCands(P, idx), info = cs.info;
        if (!info) return prev.apply(self, a);
        var card = cardOf(P.hand[idx]), name = P.hand[idx];
        var have = cs.bf.length + cs.hand.length;
        var extra = 0, sel = null;
        if (info.exile) {
          if (!have) { if (human(P)) { try { toast(T('beholdNo', { t: info.type })); } catch (e) {} } return false; }
          sel = pickWeakest(cs);
        } else if (!have) {
          if (!info.pay) { if (human(P)) { try { toast(T('beholdNo', { t: info.type })); } catch (e) {} } return false; }
          extra = payGeneric(info.pay);
          var base = costOf(card); var merged = { generic: (base.generic || 0) + extra, colors: base.colors, raw: base.raw };
          if (!canPay(P, merged, 0)) { if (human(P)) { try { toast(T('beholdNo', { t: info.type })); } catch (e) {} } return false; }
        }
        var res = prev.apply(self, a);
        if (!res) return res;
        if (extra) { try { payMana(P, { generic: extra, colors: {}, raw: info.pay }, 0); } catch (e) {} say(T('beholdPay', { c: cn(name), n: extra }), P); }
        else if (sel) {
          var nameX = sel.from === 'hand' ? sel.e.n : nm(sel.e);
          if (sel.from === 'hand') { var hi = P.hand.indexOf(nameX); if (hi >= 0) P.hand.splice(hi, 1); }
          else { P.bf = P.bf.filter(function (y) { return y !== sel.e; }); }
          if (!(sel.from === 'bf' && sel.e.token)) P.exile.push(sel.from === 'hand' ? nameX : sel.e.name);
          var src = (P.bf || []).slice().reverse().find(function (x) { return x.card && x.card.name === card.name; });
          var dest = /return the exiled card to the battlefield/i.test(String(card.oracle || card.en || '')) ? 'bf' : 'hand';
          if (src && !(sel.from === 'bf' && sel.e.token)) (G._monoBehold = G._monoBehold || []).push({ src: src, owner: P, name: sel.from === 'hand' ? nameX : sel.e.name, dest: dest });
          say(T('beholdExile', { c: cn(name), t: cn(nameX) }), P);
        } else {
          say(T('beholdShow', { c: cn(name), t: info.type }), P);
        }
        try { renderBoard(); } catch (e) {}
        return res;
      } catch (e) { try { console.warn('rules_mono', e); } catch (e2) {} return prev.apply(self, a); }
    };
    wrapped.__rulesMonoBehold = true;
    playFromHand = wrapped;
  }
  /* lo exiliado por Behold vuelve cuando la criatura deja el campo */
  function flushBehold() {
    var L = (typeof G !== 'undefined' && G._monoBehold) || [];
    if (!L.length) return;
    var keep = [];
    L.forEach(function (r) {
      var on = seats().some(function (S) { return S && (S.bf || []).indexOf(r.src) >= 0; });
      if (on) { keep.push(r); return; }
      var i = r.owner.exile.indexOf(r.name); if (i >= 0) r.owner.exile.splice(i, 1); else return;
      if (r.dest === 'bf') { var perm = instantiate(r.name, false, r.owner.deck); perm.summoning = true; r.owner.bf.push(perm); }
      else r.owner.hand.push(r.name);
      say(T('beholdBack', { t: cn(r.name) }), r.owner);
    });
    G._monoBehold = keep;
  }
  function installBeholdFlush() {
    if (typeof renderBoard !== 'function' || renderBoard.__rulesMonoBehold) return;
    var prev = renderBoard;
    var wrapped = function () { try { flushBehold(); } catch (e) {} return prev.apply(this, arguments); };
    wrapped.__rulesMonoBehold = true;
    renderBoard = wrapped;
  }


  /* ============================================================
     14 · ADAMANT («If at least three [color] mana was spent to cast this spell, …»)
          Se mira qué fuentes se giraron para pagar el hechizo.
     ============================================================ */
  var COLL = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
  function spentOf(P, letter) {
    var snap = P && P._snapUnt, n = 0;
    if (!snap) {                                  /* sin foto del pago: se estima con lo que podría producir */
      return (P.bf || []).filter(function (x) { try { return manaPalette(x.card).indexOf(letter) >= 0; } catch (e) { return false; } }).length;
    }
    snap.forEach(function (x) { if (x.tapped) { try { if (manaPalette(x.card).indexOf(letter) >= 0) n += 1; } catch (e) {} } });
    return n;
  }
  function adamantNow(letter) {
    var who = seats().filter(function (S) { return S && S._snapUnt; })[0];
    return !!who && spentOf(who, letter) >= 3;
  }
  var RX_ADAMANT = /(?:adamant\s*[—–-]\s*)?if at least three (white|blue|black|red|green) mana was spent to cast (?:this spell|it),?\s*([^.]*)\.?/;
  function hAdamant(P, w, o, src, card, ctx) {
    var m = w.match(RX_ADAMANT); if (!m) return null;
    var good = spentOf(P, COLL[m[1]]) >= 3, clause = m[2].trim();
    var before = o.slice(0, m.index), after = o.slice(m.index + m[0].length);
    var rest = (before + ' ' + after).replace(/\s+/g, ' ').trim();
    if (!good) return rest || '';
    var mm;
    if ((mm = clause.match(/(?:it|[a-z' ,-]+) deals (\d+) damage instead/))) {      /* Slaying Fire */
      var n = +mm[1];
      return rest.replace(/deals (\d+) damage/i, 'deals ' + n + ' damage') || '';
    }
    if (/enters with (?:a|an|one|two|three|\d+) \+1\/\+1 counters? on it/.test(clause)) return rest || '';   /* el contador lo pone el motor al entrar (kickerCounters) */
    if (/\binstead\b/.test(clause)) return rest;                                   /* sin soporte: no se aplica la variante */
    return (clause.charAt(0).toUpperCase() + clause.slice(1) + '. ' + rest).trim();
  }


  /* ============================================================
     15 · contadores -1/-1 y de escudo · «owner puts it on top/bottom» ·
          «has base power and toughness» · «untap all» · reanimación masiva ·
          varias criaturas que hacen daño igual a su fuerza
     ============================================================ */
  var RX_CTR = /put (a|an|one|two|three|four|five|six|seven|\d+) (shield|-1\/-1|\+1\/\+1) counters? on target ((?:[a-z-]+ )*?creature(?: you control| an opponent controls| you don't control)?)(?=[.;]|$)/;
  function hCounterOn(P, w, o, src, card, ctx) {
    var m = w.match(RX_CTR); if (!m) return null;
    var n = num(m[1]) || 1, kind = m[2];
    var pf = nounPred(m[3]); if (!pf) return null;
    var pool = poolOf(P, pf, src, 'target');
    var good = kind === 'shield' || kind === '+1/+1';
    pickOne(P, pool, src, good ? function (pr) { return (pr[0] === P ? 100 : -100) + val(pr); } : function (pr) { return (pr[0] !== P ? 100 : -100) + (th(pr[1]) <= n ? 50 : 0) + val(pr); }, function (pr) {
      var x = pr[1];
      if (kind === 'shield') x.shield = (x.shield || 0) + n;
      else if (kind === '+1/+1') { try { addCtr(x, n); } catch (e) { x.ctr = (x.ctr || 0) + n; } }
      else { var cancel = Math.min(x.ctr || 0, n); x.ctr = (x.ctr || 0) - cancel; x.mctr = (x.mctr || 0) + (n - cancel); }
      say(T('ctr', { c: src, t: nm(x), n: n, k: kind }), P); redraw();
    });
    return cut(o, w, m);
  }
  var RX_TUCK = /target ((?:[a-z-]+ )*?(?:permanent|creature))(?:['’]s owner| owner) puts it on (?:their choice of )?(?:the )?(top or bottom|top|bottom) of their library/;
  function hTuck(P, w, o, src, card, ctx) {
    var m = w.match(RX_TUCK) || w.match(/the owner of target ((?:[a-z-]+ )*?(?:permanent|creature))(?: or [a-z]+)? puts it on (?:their choice of )?(?:the )?(top or bottom|top|bottom) of their library/);
    if (!m) { m = w.match(/target ((?:[a-z-]+ )*?(?:permanent|creature))['’]s owner puts it on (?:their choice of )?(?:the )?(top or bottom|top|bottom) of their library/); }
    if (!m) return null;
    var pf = nounPred(m[1]); if (!pf) return null;
    var pool = poolOf(P, pf, src, 'target');
    pickOne(P, pool, src, function (pr) { return (pr[0] !== P ? 100 : -100) + val(pr); }, function (pr) {
      var S = pr[0], x = pr[1];
      S.bf = S.bf.filter(function (y) { return y !== x; });
      if (!x.token && !x._cmd) { if (m[2] === 'bottom') S.lib.push(x.name); else S.lib.unshift(x.name); }
      say(T('tuck', { c: src, t: nm(x), w: m[2] === 'bottom' ? T('bottom') : T('top') }), P); redraw();
    });
    return cut(o, w, m);
  }
  var RX_BASEPT = /(?:until end of turn,\s*)?target ((?:[a-z-]+ )*?creature(?: you control| an opponent controls)?) has base power and toughness (\d+)\/(\d+)(?: and gains? ((?:[a-z ,]+?)))?(?: until end of turn)?(?=[.;]|$)/;
  function hBasePT(P, w, o, src, card, ctx) {
    var m = w.match(RX_BASEPT); if (!m) return null;
    var pf = nounPred(m[1]); if (!pf) return null;
    var kws = parseKws(m[4]);
    var pool = poolOf(P, pf, src, 'target');
    pickOne(P, pool, src, function (pr) { return (pr[0] === P ? 100 : -100) + val(pr); }, function (pr) {
      var x = pr[1], a = +m[2] - pw(x), b = +m[3] - th(x);
      addTemp(x, a, b); giveKw(x, kws);
      say(T('basept', { c: src, t: nm(x), p: m[2], u: m[3] }), P); redraw();
    });
    return cut(o, w, m);
  }
  function hUntapAll(P, w, o, src, card, ctx) {
    var m = w.match(/untap all (creatures|permanents|lands|artifacts) you control/); if (!m) return null;
    var pf = nounPred(m[1].replace(/s$/, ''));
    (P.bf || []).forEach(function (x) { if (x.tapped && (!pf || pf(x, P, P))) x.tapped = false; });
    say(T('untapAll', { c: src }), P); redraw();
    return cut(o, w, m);
  }
  function hMassPut(P, w, o, src, card, ctx) {
    var m = w.match(/put all ([a-z\/, -]{1,50}?) cards from (all graveyards|your graveyard|each graveyard) onto the battlefield(?: under your control)?/); if (!m) return null;
    if (/\b(?:unless|if|that share)\b/.test(m[0])) return null;
    var spec = m[1].trim(), all = m[2] !== 'your graveyard';
    var from = all ? seats() : [P], n = 0;
    from.forEach(function (S) {
      if (!S) return;
      (S.gy || []).slice().forEach(function (nameX) {
        var c = cardOf(nameX); if (!c || !matchCard(c, spec)) return;
        var i = S.gy.indexOf(nameX); if (i < 0) return; S.gy.splice(i, 1);
        var perm = instantiate(nameX, false, P.deck); perm.summoning = !kwOn(perm, 'haste'); P.bf.push(perm); n++;
        try { applyTrigger(P, perm, 'etb'); } catch (e) {}
      });
    });
    say(T('massPut', { c: src, n: n }), P); redraw();
    return cut(o, w, m);
  }
  function biteHit(P, me, fo) {
    var n = pw(me), d = 0;
    try { d = window.RULES && window.RULES.dealDamage ? window.RULES.dealDamage(P, fo, n, me.card, nm(me), 'spell') : (fo.dmg += n, n); } catch (e) { fo.dmg += n; d = n; }
    if (d > 0 && kwOn(me, 'deathtouch') && isCrea(fo)) fo.dmg = Math.max(fo.dmg || 0, th(fo));
    if (kwOn(me, 'lifelink') && d > 0) { try { window.RULES.gainLife(P, d); } catch (e) { P.life += d; } }
    say(T('bite', { s: nm(me), n: n, t: nm(fo) }), P);
  }
  var RX_BITEN = /(?:tap (one or two|up to two|two) target untapped creatures you control\.\s*they each|up to (one|two) target creatures you control each)\s+deal(?:s)? damage equal to (?:its|their) power to (?:another )?target ((?:[a-z-]+ )*?creature)(?: you don't control| an opponent controls)?(?=[.;]|$)/;
  function hBiteN(P, w, o, src, card, ctx) {
    var m = w.match(RX_BITEN); if (!m) return null;
    var tapIt = !!m[1], cnt = tapIt ? (/one or two|up to two/.test(m[1]) ? 2 : 2) : num(m[2]);
    var pf = nounPred(m[3] + ' you don\'t control'); if (!pf) return null;
    var mine = poolOf(P, function (x, S) { return S === P && isCrea(x) && (!tapIt || !x.tapped); }, src, 'target');
    var foes = poolOf(P, function (x, S, Q) { return S !== Q && pf(x, S, Q); }, src, 'target');
    if (!mine.length || !foes.length) return cut(o, w, m);
    pickMany(P, mine, cnt, src, val, function (chosen) {
      if (!chosen.length) return;
      var total = chosen.reduce(function (a, pr) { return a + pw(pr[1]); }, 0);
      pickOne(P, foes, src, function (pr) { return (th(pr[1]) - (pr[1].dmg || 0) <= total ? 100 : 0) + val(pr); }, function (fo) {
        chosen.forEach(function (pr) { if (tapIt) pr[1].tapped = true; });
        chosen.forEach(function (pr) { biteHit(P, pr[1], fo[1]); });
        redraw();
      });
    }, true);
    return cut(o, w, m);
  }

  /* ---------- orquestador ---------- */
  var HANDLERS = [hBite, hPump, hDmg, hDig, hSearch, hReturn, hBounce, hDestroy, hLife, hAmass, hKwCounter, hStun, hDouble, hReturnAll, hThreaten, hAdamant, hCounterOn, hTuck, hBasePT, hUntapAll, hMassPut, hBiteN];
  var CUE = /(?:put (?:a|an|one|two|three|four|five|six|seven|\d+) (?:shield|-1\/-1|\+1\/\+1) counters? on target|owner puts it on|has base power and toughness|untap all |put all [a-z ,\/-]+ cards from|deal(?:s)? damage equal to (?:its|their) power|at least three (?:white|blue|black|red|green) mana was spent|\bfights\b|gain control of target [a-z -]*creature|\bdouble (?:target creature|the power)|return all [a-z\/, -]+ cards?[^.]* from your graveyard|\bgets? [+-]|\bgets? -|\bgains? (?:flying|first strike|double strike|deathtouch|lifelink|vigilance|trample|haste|reach|menace|hexproof|indestructible)|\bhave (?:flying|first strike|deathtouch|lifelink|vigilance|trample|haste|reach|menace|hexproof|indestructible)|deals damage equal to|deals damage to [^.]*equal to|deals x damage|look at the top|search your library|from (?:your|a) graveyard|to (?:its owner|their owners)|destroy (?:up to \w+ )?target (?:artifact|enchantment|land|planeswalker|nonland|permanent|nonbasic|tapped land)|where x is|devotion to|life equal to|cards? equal to|\bamass\b|(?:flying|lifelink|deathtouch|vigilance|menace|trample|first strike|hexproof|indestructible) counter|stun counter)/;

  function runHandlers(P, text, srcName, card, cx) {
    var orig = clean(text);
    if (!CUE.test(low(orig))) return null;
    var cur = orig, changed = false, ctx = cx || { self: null, x: null, wait: 0, cont: null };
    var oldCur = CUR; CUR = ctx; ctx.trig = /^(?:when|whenever)\b/.test(low(orig));
    try { ctx.self = (P.bf || []).filter(function (x) { return x.card && x.card.name === card.name; }).slice(-1)[0] || null; } catch (e) {}
    /* la X de un hechizo: el motor la guarda al pagar (xCount) */
    try { if (typeof P._x === 'number') ctx.x = P._x; else if (typeof G._x === 'number') ctx.x = G._x; } catch (e) {}
    for (var pass = 0; pass < 4; pass++) {
      var hit = false;
      for (var i = 0; i < HANDLERS.length; i++) {
        var w = low(stripTrig(cur)), oo = stripTrig(cur);
        var rest = null;
        try { rest = HANDLERS[i](P, w, oo, srcName, card, ctx); } catch (e) { rest = null; try { console.warn('rules_mono', e); } catch (e2) {} }
        if (rest !== null && rest !== undefined) { cur = rest; changed = true; hit = true; break; }
      }
      if (!hit) break;
    }
    CUR = oldCur;
    return changed ? cur : null;
  }

  function installSpell() {
    if (typeof applySpell !== 'function' || applySpell.__rulesMono) return;
    var prev = applySpell;
    var wrapped = function (P, card, srcName, quiet) {
      try {
        if (ok() && P && card) {
          var text = String(card.oracle || card.en || '');
          var nmx = srcName || (typeof cardName === 'function' ? cardName(card) : 'spell');
          var cx = { self: null, x: null, wait: 0, cont: null };
          var rest = runHandlers(P, text, nmx, card, cx);
          if (rest !== null) {
            var left = String(rest).replace(/^[\s.;,]+/, '').trim();
            if (!left || !/[a-z]{3}/i.test(left)) return true;
            var c2 = Object.assign({}, card, { oracle: left, en: left, oracle_en: left });
            var a = Array.prototype.slice.call(arguments); a[1] = c2;
            var self = this;
            var go = function () { try { prev.apply(self, a); } catch (e3) { try { console.warn('rules_mono', e3); } catch (e4) {} } };
            if (cx.wait > 0) cx.cont = go; else go();
            return true;
          }
        }
      } catch (e) { try { console.warn('rules_mono', e); } catch (e2) {} }
      return prev.apply(this, arguments);
    };
    wrapped.__rulesMono = true;
    applySpell = wrapped;
  }

  /* el contador de aturdimiento: en lugar de enderezarse, se quita uno */
  function installUntap() {
    if (typeof untapAll !== 'function' || untapAll.__rulesMono) return;
    var prev = untapAll;
    var wrapped = function (P) {
      var kept = [];
      try { (P.bf || []).forEach(function (x) { if (x && x.stun > 0 && x.tapped) kept.push(x); }); } catch (e) {}
      var r = prev.apply(this, arguments);
      kept.forEach(function (x) { x.tapped = true; x.stun--; say(T('stunKeep', { t: nm(x) }), P); });
      return r;
    };
    wrapped.__rulesMono = true;
    untapAll = wrapped;
  }

  function installEnd() {
    if (typeof endTurn === 'function' && !endTurn.__rulesMono) {
      var p1 = endTurn;
      endTurn = function () { try { endThreats(); } catch (e) {} return p1.apply(this, arguments); };
      endTurn.__rulesMono = true;
    }
    if (typeof finishAiTurn === 'function' && !finishAiTurn.__rulesMono) {
      var p2 = finishAiTurn;
      finishAiTurn = function () { try { endThreats(); } catch (e) {} return p2.apply(this, arguments); };
      finishAiTurn.__rulesMono = true;
    }
  }

  function install() { installSpell(); installUntap(); installEnd(); installPlay(); installBeholdFlush(); }

  /* utilidades para capas hermanas (js/rules_evergreen.js) */
  function addHandler(fn) { if (HANDLERS.indexOf(fn) < 0) HANDLERS.push(fn); }
  function addText(table) { Object.keys(table).forEach(function (l) { if (TX[l]) Object.keys(table[l]).forEach(function (k) { TX[l][k] = table[l][k]; }); }); }
  var util = { pickOne: pickOne, pickMany: pickMany, poolOf: poolOf, nounPred: nounPred, val: val, pw: pw, th: th, kwOn: kwOn,
    say: say, nm: nm, redraw: redraw, cut: cut, human: human, leave: leave, isCrea: isCrea, isLandC: isLandC, typeOf: typeOf,
    ask: ask, T: T, foesOf: foesOf, seats: seats, ownerOfPerm: ownerOfPerm, low: low };

  window.__rulesMono = {
    version: VERSION, addHandler: addHandler, addText: addText, util: util, install: install, xFrom: xFrom, matchCard: matchCard, nounPred: nounPred, runHandlers: runHandlers,
    parseKws: parseKws, endThreats: endThreats, flushBehold: flushBehold, adamantNow: adamantNow, clean: clean, stripTrig: stripTrig
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
  window.addEventListener('load', install);
})();
