/* ============================================================
   rules-evergreen · habilidades perennes y acciones de palabra clave
   ------------------------------------------------------------
   Se auditó cada una con el motor real (tools/evergreen_check.py).
   Ya estaban bien: Deathtouch, First strike, Double strike, Flying/Reach
   (en la IA y la arena), Haste, Hexproof, Indestructible, Lifelink,
   Menace, Protection, Trample, Vigilance, Defender, Flash, Enchant,
   Sacrifice, Exile, Create, Mill, Tap/Untap y Scry/Surveil.

   Faltaba o fallaba:
     1. Ward: si no podías pagar, el hechizo se resolvía igual
        (arreglado en js/rules_core.js: el «sello» anti doble pago
        repetía «válido» en la segunda consulta).
     2. resolveCombat aceptaba bloqueos ilegales: un bloqueador sin
        flying/reach contra un volador, un bloqueador girado, o una
        criatura que «can't be blocked».
     3. Fight: el daño ignoraba Deathtouch, Lifelink y Protection.
     4. Equip: el equipo solo se anexaba al entrar. Ahora es una
        habilidad activada a velocidad de conjuro (tu turno, pila
        vacía): botón «Equipar» sobre el equipo y la IA lo mueve a su
        mejor criatura.

   No toca el motor base: envuelve resolveCombat, renderBoard y aiCast.
   Implementación propia (no copia código de Forge).
   ============================================================ */
(function () {
  'use strict';
  if (window.EVERGREEN) return;
  var M = window.__rulesMono;
  if (!M || !M.util) { try { console.warn('rules_evergreen: falta rules_mono'); } catch (e) {} return; }
  var U = M.util, T = U.T, say = U.say, nm = U.nm, low = U.low;

  M.addText({
    es: { fight: '{a} y {b} luchan.', equip: '{p} equipa {e} a {t}.', equipBtn: 'Equipar', equipTitle: 'Equipar {e} ({c})', equipPick: 'Equipar a…', equipNo: 'No se puede equipar ahora.', shieldHold: 'Contador de escudo en {t}: el daño no lo destruye.' },
    en: { fight: '{a} and {b} fight.', equip: '{p} equips {e} to {t}.', equipBtn: 'Equip', equipTitle: 'Equip {e} ({c})', equipPick: 'Equip to…', equipNo: 'You can\'t equip right now.', shieldHold: 'Shield counter on {t}: the damage doesn\'t destroy it.' },
    fr: { fight: '{a} et {b} se battent.', equip: '{p} équipe {e} sur {t}.', equipBtn: 'Équiper', equipTitle: 'Équiper {e} ({c})', equipPick: 'Équiper…', equipNo: 'Impossible d\'équiper maintenant.', shieldHold: 'Marqueur bouclier sur {t} : les dégâts ne le détruisent pas.' }
  });

  function ok() { return typeof G !== 'undefined' && G && G.you && G.ai; }
  function oracleOf(c) { return String((c && (c.oracle || c.en || c.oracle_en)) || ''); }
  function protects(tgtCard, srcCard) { try { return !!(window.combatProtects && window.combatProtects(tgtCard, srcCard)); } catch (e) { return false; } }

  function fireGain(P) {
    try { if (window.__setRules && window.__setRules.lifeGainTriggers) window.__setRules.lifeGainTriggers(P); } catch (e) {}
  }
  /* RULES.gainLife (lo usan mis capas y otras) tampoco avisaba a los disparadores */
  function installLife() {
    if (!window.RULES || typeof window.RULES.gainLife !== 'function' || window.RULES.gainLife.__evergreen) return;
    var prev = window.RULES.gainLife;
    var wrapped = function (P) {
      var before = P ? P.life : 0, ev0 = P ? (P._lgEvent || 0) : 0;
      var r = prev.apply(this, arguments);
      try { if (P && P.life > before && (P._lgEvent || 0) === ev0 && !P._lgTrig) fireGain(P); } catch (e) {}
      return r;
    };
    wrapped.__evergreen = true;
    window.RULES.gainLife = wrapped;
  }

  /* ============================================================
     2 · bloqueos legales en resolveCombat
     ============================================================ */
  function legalBlock(a, b) {
    if (!a || !b) return false;
    if (b.tapped) return false;                                                   /* una criatura girada no bloquea */
    if (U.kwOn(a, 'flying') && !(U.kwOn(b, 'flying') || U.kwOn(b, 'reach'))) return false;
    if (/\bcan['’]t be blocked\b(?! except| by)/i.test(oracleOf(a.card))) return false;
    if (/\bcan['’]t block\b/i.test(oracleOf(b.card)) && !/\bcan['’]t block (?:alone|creatures with)/i.test(oracleOf(b.card))) return false;
    const small = oracleOf(a.card).match(/can['’]t be blocked by creatures with power (\d+) or less/i);
    if (small && pwOf(b) <= +small[1]) return false;
    return true;
  }
  function sanitizeBlocks(atkP, defP, attackers, blocks) {
    var out = {};
    Object.keys(blocks || {}).forEach(function (k) { out[k] = blocks[k]; });
    (attackers || []).forEach(function (a) {
      if (out[a.id] == null) return;
      var ids = [].concat(out[a.id]);
      var keep = ids.filter(function (id) { var b = (defP.bf || []).find(function (x) { return x.id === id; }); return !b || legalBlock(a, b); });
      if (keep.length !== ids.length) out[a.id] = keep.length ? (Array.isArray(out[a.id]) ? keep : keep[0]) : null;
      if (out[a.id] == null) delete out[a.id];
    });
    return out;
  }
  function installCombat() {
    if (typeof resolveCombat !== 'function' || resolveCombat.__evergreen) return;
    var prev = resolveCombat;
    var wrapped = function (atkP, defP, attackers, blocks) {
      var a = Array.prototype.slice.call(arguments);
      try { if (ok() && atkP && defP && attackers) a[3] = sanitizeBlocks(atkP, defP, attackers, blocks || {}); } catch (e) {}
      var snap = ok() ? [[G.you, G.you.life, G.you._lgEvent || 0], [G.ai, G.ai.life, G.ai._lgEvent || 0]] : [];
      var r = prev.apply(this, a);
      /* el vínculo vital de combate subía la vida sin avisar a «whenever you gain life» */
      try { snap.forEach(function (x) { if (x[0].life > x[1] && (x[0]._lgEvent || 0) === x[2]) fireGain(x[0]); }); } catch (e) {}
      return r;
    };
    wrapped.__evergreen = true;
    resolveCombat = wrapped;
  }

  /* ============================================================
     3 · Fight
     ============================================================ */
  function strike(src, tgt, owner) {
    var n = U.pw(src); if (n <= 0) return 0;
    if (protects(tgt.card, src.card)) return 0;
    tgt.dmg = (tgt.dmg || 0) + n;
    if (U.kwOn(src, 'deathtouch')) tgt.dmg = Math.max(tgt.dmg, U.th(tgt));
    if (U.kwOn(src, 'lifelink') && owner) { try { window.RULES.gainLife(owner, n); } catch (e) { owner.life += n; } }
    return n;
  }
  function doFight(P, a, b) {
    var oa = U.ownerOfPerm(a), ob = U.ownerOfPerm(b);
    if (!oa || !ob || a === b) return;
    var da = U.pw(a), db = U.pw(b);                                              /* daño simultáneo: se mide antes de aplicar */
    strike(a, b, oa); strike(b, a, ob);
    say(T('fight', { a: nm(a), b: nm(b) }), P);
    U.redraw();
    void da; void db;
  }
  var RX_FIGHT = /(target creature you control|target [a-z-]+ creature you control|this creature|it)\s+fights\s+(?:up to one\s+)?(?:another\s+)?target ((?:[a-z-]+ )*?creature)(?: you don't control| an opponent controls| your opponents control)?(?=[.;,]|$)/;
  function hFight(P, w, o, src, card, ctx) {
    var m = w.match(RX_FIGHT); if (!m) return null;
    if (/\b(?:unless|instead|if|for each)\b/.test(m[0])) return null;
    var who = m[1];
    var foePred = U.nounPred(m[2] + ' you don\'t control'); if (!foePred) return null;
    var foes = U.poolOf(P, function (x, S, Q) { return S !== Q && foePred(x, S, Q); }, src, 'target');
    if (!foes.length) return U.cut(o, w, m);
    function go(me) {
      U.pickOne(P, foes, src, function (pr) { var kill = U.th(pr[1]) - (pr[1].dmg || 0) <= U.pw(me); return (kill ? 100 : 0) - (U.th(me) <= U.pw(pr[1]) ? 60 : 0) + U.val(pr); },
        function (fo) { doFight(P, me, fo[1]); });
    }
    if (who === 'this creature' || who === 'it') {
      var self = ctx && ctx.self; if (!self) return null;
      go(self);
    } else {
      var mePred = U.nounPred(who.replace(/^target /, ''));
      if (!mePred) return null;
      var mine = U.poolOf(P, function (x, S, Q) { return S === Q && mePred(x, S, Q); }, src, 'target');
      if (!mine.length) return U.cut(o, w, m);
      U.pickOne(P, mine, src, function (pr) { return U.val(pr); }, function (me) { go(me[1]); });
    }
    return U.cut(o, w, m);
  }

  /* ============================================================
     4 · Equipar
     ============================================================ */
  function isEquipment(card) { return /\bequipment\b/.test(U.typeOf(card)); }
  function equipInfo(card) {
    var o = oracleOf(card);
    var m = o.match(/(?:^|\n|\. )equip(?:\s+([a-z]+)(?:\s+creature)?)?\s*(?:—|-|:)?\s*((?:\{[^}]+\})+)/i);
    if (!m) return null;
    return { cost: m[2], qual: m[1] && !/^creature$/i.test(m[1]) ? low(m[1]) : null };
  }
  function costObj(cost) { return costOf({ mana: cost }); }
  function myTurn(P) { return P === G.you ? G.turn === 'you' : G.turn !== 'you'; }
  function equipWindow(P) {
    if (!ok() || !myTurn(P)) return false;
    if (P === G.you && G.phase === 'combat') return false;                       /* velocidad de conjuro */
    if (Array.isArray(G.stack) && G.stack.length) return false;
    return true;
  }
  function canEquip(P, perm) {
    if (!perm || !perm.card || (P.bf || []).indexOf(perm) < 0 || !isEquipment(perm.card)) return false;
    var info = equipInfo(perm.card); if (!info) return false;
    if (!equipWindow(P)) return false;
    try { return canPay(P, costObj(info.cost), 0); } catch (e) { return false; }
  }
  function legalTarget(perm, tgt, P) {
    if (!tgt || !tgt.card || (P.bf || []).indexOf(tgt) < 0 || !U.isCrea(tgt)) return false;
    if (protects(tgt.card, perm.card)) return false;                              /* protection impide ser equipada */
    var info = equipInfo(perm.card);
    if (info && info.qual && U.typeOf(tgt.card).indexOf(info.qual) < 0) return false;
    return true;
  }
  /* devuelve true si se equipó */
  function equip(P, perm, tgt) {
    if (!ok() || !canEquip(P, perm) || !legalTarget(perm, tgt, P)) return false;
    if (perm.equipTo === tgt.id) return false;
    var info = equipInfo(perm.card);
    try { payMana(P, costObj(info.cost), 0); } catch (e) { return false; }
    perm.equipTo = tgt.id;
    say(T('equip', { p: P.name, e: nm(perm), t: nm(tgt) }), P);
    U.redraw();
    return true;
  }
  function equipTargets(P, perm) { return (P.bf || []).filter(function (x) { return legalTarget(perm, x, P); }); }

  function openEquipPicker(perm) {
    var P = G.you, pool = equipTargets(P, perm).filter(function (x) { return x.id !== perm.equipTo; });
    if (!pool.length || !canEquip(P, perm)) { try { toast(T('equipNo')); } catch (e) {} return; }
    var pairs = pool.map(function (x) { return [P, x]; });
    if (!window.RULES || !window.RULES.picker) { equip(P, perm, pool[0]); return; }
    var opts = pairs.map(function (pr) { var img = ''; try { img = cardImg(pr[1].card); } catch (e) {} return { label: nm(pr[1]) + ' · ' + U.pw(pr[1]) + '/' + U.th(pr[1]), tip: nm(pr[1]), img: img, tag: 'creature', side: 'mine' }; });
    window.RULES.picker(T('equipPick'), nm(perm), opts, function (i) { if (pool[i]) equip(P, perm, pool[i]); }, undefined, false);
  }

  function paintEquip() {
    if (!ok() || typeof document === 'undefined') return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-perm]'), function (el) {
      var id = +el.dataset.perm, perm = (G.you.bf || []).find(function (x) { return x.id === id; });
      var old = el.querySelector('.rev-equip');
      if (!perm || !isEquipment(perm.card) || !canEquip(G.you, perm) || !equipTargets(G.you, perm).some(function (x) { return x.id !== perm.equipTo; })) { if (old) old.remove(); return; }
      if (old) return;
      var info = equipInfo(perm.card);
      var b = document.createElement('button');
      b.className = 'rev-equip'; b.type = 'button'; b.textContent = '⚔ ' + T('equipBtn');
      b.title = T('equipTitle', { e: nm(perm), c: info.cost });
      b.style.cssText = 'position:absolute;left:3px;bottom:3px;z-index:8;height:18px;padding:0 5px;border-radius:6px;border:1px solid #e2e8ff;background:#b9c7f5;color:#0a1024;font:600 11px/1 system-ui,sans-serif;cursor:pointer;';
      b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); try { openEquipPicker(perm); } catch (e) {} };
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      el.appendChild(b);
    });
  }
  function installBoard() {
    if (typeof renderBoard !== 'function' || renderBoard.__evergreen) return;
    var prev = renderBoard;
    var wrapped = function () { var r = prev.apply(this, arguments); try { paintEquip(); } catch (e) {} return r; };
    wrapped.__evergreen = true;
    renderBoard = wrapped;
  }

  /* IA: lleva cada equipo a su mejor criatura si merece la pena */
  function aiEquip(P) {
    if (!ok() || !P) return 0;
    var n = 0;
    (P.bf || []).filter(function (x) { return isEquipment(x.card) && equipInfo(x.card); }).forEach(function (perm) {
      var cands = equipTargets(P, perm).filter(function (x) { return !U.kwOn(x, 'defender'); });
      if (!cands.length) return;
      cands.sort(function (a, b) { return (U.pw(b) + U.th(b) * 0.3) - (U.pw(a) + U.th(a) * 0.3); });
      var best = cands[0], cur = (P.bf || []).find(function (x) { return x.id === perm.equipTo; });
      if (cur && (cur === best || U.pw(best) - U.pw(cur) < 2)) return;            /* no gasta maná por una mejora mínima */
      if (equip(P, perm, best)) n++;
    });
    return n;
  }
  function installAi() {
    if (typeof aiCast !== 'function' || aiCast.__evergreen) return;
    var prev = aiCast;
    var wrapped = function (P) {
      var r = prev.apply(this, arguments);
      var done = function () { try { aiEquip(P); } catch (e) {} };
      if (r && typeof r.then === 'function') return r.then(function (v) { done(); return v; });
      done(); return r;
    };
    wrapped.__evergreen = true;
    aiCast = wrapped;
  }


  /* ============================================================
     5 · «exile … until this leaves the battlefield»
         (Banishing Light, Seal Away, Prison Realm…): js/rules_banish.js
         lo resolvía bien, pero otra capa lo esquivaba y el motor base
         exiliaba para siempre. Se vuelve a colocar este gancho el último.
     ============================================================ */
  function installBanish() {
    if (typeof applyTrigger !== 'function' || applyTrigger.__evergreenBanish || !window.BANISH || !window.BANISH.resolveEtb) return;
    var prev = applyTrigger;
    var wrapped = function (P, perm, kind) {
      var st = null, card = perm && perm.card;
      if (kind === 'etb' && card && !perm._banishDone) {
        try { st = window.BANISH.resolveEtb(P, perm); } catch (e) { st = null; }
        if (st) { perm._banishDone = true; card.oracle = st.kept; }
      }
      try { return prev.apply(this, arguments); }
      finally { if (st) card.oracle = st.full; try { window.BANISH.flush(); } catch (e) {} }
    };
    wrapped.__evergreenBanish = true;
    applyTrigger = wrapped;
  }

  /* ============================================================
     6 · contador de escudo y daño letal
         rules_sets.js solo lo gastaba en killPermanent («destroy»); el daño de
         combate o de hechizo que mataba por checkDeaths lo ignoraba.
     ============================================================ */
  function installShield() {
    if (typeof checkDeaths !== 'function' || checkDeaths.__evergreenShield) return;
    var prev = checkDeaths;
    var wrapped = function () {
      try {
        if (ok()) [G.you, G.ai].concat(G.seats || []).forEach(function (S) {
          (S && S.bf || []).forEach(function (x) {
            if (x && x.shield > 0 && U.isCrea(x) && (x.dmg || 0) > 0 && (x.dmg || 0) >= U.th(x) && !U.kwOn(x, 'indestructible')) {
              x.shield -= 1; x.dmg = 0;
              say(T('shieldHold', { t: nm(x) }), S);
            }
          });
        });
      } catch (e) {}
      return prev.apply(this, arguments);
    };
    wrapped.__evergreenShield = true;
    checkDeaths = wrapped;
  }

  /* ============================================================
     7 · Habilidades activadas que no se pueden usar ahora
         rules_core solo pone el botón ◈ cuando la habilidad se puede usar, así que una
         criatura con mareo de invocación (o girada, o sin maná) parecía no tener
         habilidad. Ahora el botón sale atenuado y dice por qué.
     ============================================================ */
  M.addText({
    es: { whySick: 'Tiene mareo de invocación: no puede usar habilidades con {T} hasta tu próximo turno.', whyTapped: 'Está girada.', whyMana: 'No tienes maná para pagar el coste.', whyNow: 'No se puede activar ahora.' },
    en: { whySick: 'Summoning sick: it can\'t use {T} abilities until your next turn.', whyTapped: 'It\'s tapped.', whyMana: 'You can\'t pay the cost.', whyNow: 'It can\'t be activated now.' },
    fr: { whySick: 'Mal d\'invocation : elle ne peut pas utiliser de capacité {T} avant votre prochain tour.', whyTapped: 'Elle est engagée.', whyMana: 'Vous ne pouvez pas payer le coût.', whyNow: 'Impossible de l\'activer maintenant.' }
  });
  function whyNot(P, perm, a) {
    if (a.tap && perm.tapped) return T('whyTapped');
    if (a.tap && U.isCrea(perm) && perm.summoning) return T('whySick');
    if (a.mana) { try { if (!canPay(P, costOf({ mana: a.mana }), 0)) return T('whyMana'); } catch (e) {} }
    return T('whyNow');
  }
  function paintDisabledAbilities() {
    if (!ok() || !window.RULES || !window.RULES.allAbilities || typeof document === 'undefined') return;
    Array.prototype.forEach.call(document.querySelectorAll('#jYouBf .bcard[data-perm]'), function (el) {
      var perm = (G.you.bf || []).find(function (x) { return x.id === +el.dataset.perm; });
      var old = el.querySelector('.rules-act');
      if (!perm || !perm.card) { return; }
      var abs; try { abs = window.RULES.allAbilities(perm.card); } catch (e) { abs = []; }
      if (old && !old.classList.contains('rev-dis')) return;                 /* ya hay un botón normal */
      var usable = abs.some(function (a) { return window.RULES.canUse(G.you, perm, a); });
      if (usable) { if (old) old.remove(); return; }
      if (!abs.length) { if (old) old.remove(); return; }
      var reason = whyNot(G.you, perm, abs[0]);
      if (old) { old.title = reason; return; }
      var b = document.createElement('button');
      b.className = 'rules-act rev-dis'; b.type = 'button'; b.textContent = '◈'; b.title = reason;
      b.style.opacity = '.4';
      b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); try { toast(reason); } catch (e) {} };
      el.appendChild(b);
    });
  }
  function installAbilityHint() {
    if (typeof renderBoard !== 'function' || renderBoard.__evergreenHint) return;
    var prev = renderBoard;
    var wrapped = function () { var r = prev.apply(this, arguments); try { paintDisabledAbilities(); } catch (e) {} return r; };
    wrapped.__evergreenHint = true;
    renderBoard = wrapped;
  }

  function install() { installAbilityHint(); installCombat(); installBoard(); installAi(); installBanish(); installShield(); installLife(); }
  M.addHandler(hFight);
  window.EVERGREEN = { version: 'rules-evergreen 1', install: install, legalBlock: legalBlock, sanitizeBlocks: sanitizeBlocks, doFight: doFight, equip: equip, canEquip: canEquip, aiEquip: aiEquip, equipInfo: equipInfo };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  window.addEventListener('load', install);
})();
