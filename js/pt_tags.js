/* ============================================================
   pt-tags · modificadores de fuerza/resistencia como etiquetas (15 dic 2026)
   ------------------------------------------------------------
   Antes la carta solo enseñaba el total («5/3»). Ahora, además del
   total, cada fuente de bonificación aparece como una etiqueta:

     ● contadores +1/+1 / −1/−1        (dorada, círculo lleno)
     ○ hasta fin de turno              (azul, anillo)
     ▲ efecto permanente               (verde azulado, triángulo)
     ■ equipo (con su nombre)          (violeta, cuadrado)
     ◆ aura (con su nombre)            (rosa, rombo)
     ▲ efecto continuo (señor, devoción, set…)  (verde, triángulo)

   Cada etiqueta lleva forma + color (no solo color) y los negativos
   salen en rojo. El total no cambia: es el mismo pwOf/thOf del motor.
   «Efecto continuo» se obtiene por diferencia con el total real de
   bonusOf, así que nunca se inventa ni se pierde un punto aunque otras
   capas añadan bonificaciones nuevas.
   ============================================================ */
(function () {
  'use strict';
  if (window.__ptTags) return;

  var TX = {
    es: { ctr: 'Contadores', tmp: 'Hasta fin de turno', perm: 'Efecto permanente', eq: 'Equipo', aura: 'Aura', st: 'Efecto continuo', base: 'Base', mods: 'Modificadores', more: 'más' },
    en: { ctr: 'Counters', tmp: 'Until end of turn', perm: 'Permanent effect', eq: 'Equipment', aura: 'Aura', st: 'Continuous effect', base: 'Base', mods: 'Modifiers', more: 'more' },
    fr: { ctr: 'Marqueurs', tmp: 'Jusqu’à la fin du tour', perm: 'Effet permanent', eq: 'Équipement', aura: 'Aura', st: 'Effet continu', base: 'Base', mods: 'Modificateurs', more: 'de plus' }
  };
  function tx() {
    var l = 'es';
    try { l = ((typeof LANG !== 'undefined' && LANG) || document.documentElement.lang || 'es').slice(0, 2); } catch (e) {}
    return TX[l] || TX.es;
  }
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  function sg(n) { return n >= 0 ? '+' + n : '−' + Math.abs(n); }
  function pair(p, t) { return sg(p) + '/' + sg(t); }
  function nameOf(x) { try { return typeof cardName === 'function' ? cardName(x.card) : (x.name || ''); } catch (e) { return x && x.name || ''; } }
  function isCrea(x) { try { return typeof isCreature === 'function' ? isCreature(x) : !!(x && x.card && x.card.creature && !x.card.land); } catch (e) { return false; } }
  function ownerOfPerm(x) { try { return typeof ownerOf === 'function' ? ownerOf(x) : null; } catch (e) { return null; } }
  function bonus(x, k) { try { return typeof bonusOf === 'function' ? (Number(bonusOf(x, k)) || 0) : 0; } catch (e) { return 0; } }

  /* Desglose: lista de {k, p, t, name?} (solo fuentes con efecto) + base y total. */
  function mods(x) {
    if (!x || !x.card || !isCrea(x)) return null;
    var list = [];
    var ctr = (x.ctr || 0) - (x.mctr || 0);
    if (ctr) list.push({ k: 'ctr', p: ctr, t: ctr });
    var tp = (x.tempBoost || 0) + (x.tempBoostP || 0), tt = (x.tempBoost || 0) + (x.tempBoostT || 0);
    if (tp || tt) list.push({ k: 'tmp', p: tp, t: tt });
    var ap = (x.a || 0) - tp, at = (x.b || 0) - tt;
    if (ap || at) list.push({ k: 'perm', p: ap, t: at });

    /* equipo y auras que se pueden identificar con seguridad */
    var bp = bonus(x, 'p'), bt = bonus(x, 't');
    var ident = [], idP = 0, idT = 0;
    var P = ownerOfPerm(x);
    if (P && P.bf) {
      P.bf.forEach(function (s) {
        if (!s || !s.card || s === x) return;
        var o = String(s.card.oracle || '').toLowerCase(), m;
        if ((s.card.kw || []).indexOf('equip') >= 0 && s.equipTo === x.id) {
          m = o.match(/equipped creature gets ([+-]\d+)\/([+-]\d+)/);
          if (m) { ident.push({ k: 'eq', p: +m[1], t: +m[2], name: nameOf(s) }); idP += +m[1]; idT += +m[2]; }
        } else if (s.attachTo === x.id) {
          m = o.match(/enchanted creature gets ([+-]\d+)\/([+-]\d+)/);
          if (m) { ident.push({ k: 'aura', p: +m[1], t: +m[2], name: nameOf(s) }); idP += +m[1]; idT += +m[2]; }
        }
      });
    }
    var remP = bp - idP, remT = bt - idT;
    if (ident.length && (remP < 0 || remT < 0) && (bp >= 0 && bt >= 0)) {
      /* lo identificado no cuadra con el total del motor: no lo atribuyo, todo va a «efecto continuo» */
      ident = []; remP = bp; remT = bt;
    }
    ident.forEach(function (i) { list.push(i); });
    if (remP || remT) list.push({ k: 'st', p: remP, t: remT });

    var basePow = x.pow || 0, baseTou = x.tou || 0;
    var pw = typeof pwOf === 'function' ? pwOf(x) : basePow + (x.a || 0) + ctr + bp;
    var th = typeof thOf === 'function' ? thOf(x) : baseTou + (x.b || 0) + ctr + bt;
    return { list: list, base: [basePow, baseTou], total: [pw, th] };
  }

  function tagTitle(m, T) {
    var parts = [T.base + ' ' + m.base[0] + '/' + m.base[1]];
    m.list.forEach(function (i) { parts.push(T[i.k] + (i.name ? ' (' + i.name + ')' : '') + ' ' + pair(i.p, i.t)); });
    return parts.join(' · ') + ' = ' + m.total[0] + '/' + m.total[1];
  }
  var MAX = 3;
  /* etiquetas sobre la carta del campo */
  function tagsHtml(m) {
    if (!m || !m.list.length) return '';
    var T = tx(), shown = m.list.slice(0, MAX), hidden = m.list.slice(MAX);
    var h = '<span class="mods" role="img" aria-label="' + esc(T.mods + ': ' + tagTitle(m, T)) + '">';
    shown.forEach(function (i) {
      var neg = (i.p + i.t) < 0 || (i.p < 0 && i.t <= 0) || (i.t < 0 && i.p <= 0);
      h += '<i class="mod mod-' + i.k + (neg ? ' neg' : '') + '">' + esc(pair(i.p, i.t)) + '</i>';
    });
    if (hidden.length) h += '<i class="mod mod-more" title="' + esc(hidden.map(function (i) { return T[i.k] + ' ' + pair(i.p, i.t); }).join(' · ')) + '">+' + hidden.length + ' ' + esc(T.more) + '</i>';
    return h + '</span>';
  }
  /* bloque completo para la vista ampliada */
  function zoomHtml(perm) {
    var m = mods(perm);
    if (!m || !m.list.length) return '';
    var T = tx(), h = '<div class="czi-mods"><b>' + esc(T.base + ' ' + m.base[0] + '/' + m.base[1]) + '</b>';
    m.list.forEach(function (i) {
      var neg = (i.p + i.t) < 0;
      h += '<span class="mod mod-' + i.k + (neg ? ' neg' : '') + '">' + esc(pair(i.p, i.t)) + '<em>' + esc(T[i.k] + (i.name ? ' · ' + i.name : '')) + '</em></span>';
    });
    return h + '</div>';
  }
  function sigOf(x) {
    var m = mods(x);
    return m ? m.list.map(function (i) { return i.k + i.p + ',' + i.t + (i.name || ''); }).join(';') : '';
  }

  function install() {
    if (typeof permInner !== 'function' || permInner.__ptTags) return;
    var innerBase = permInner;
    var inner = function (x) {
      var html = innerBase.apply(this, arguments);
      try {
        var m = mods(x);
        if (!m) return html;
        var T = tx();
        /* el total sigue siendo el del motor; se colorea y su tooltip explica la suma */
        var diff = (m.total[0] - m.base[0]) + (m.total[1] - m.base[1]);
        var cls = diff > 0 ? ' buff' : (diff < 0 ? ' debuff' : '');
        html = html.replace(/<span class="pt([^"]*)">/, function (all, c) {
          return '<span class="pt' + c + cls + '" title="' + esc(tagTitle(m, T)) + '">';
        });
        return html + tagsHtml(m);
      } catch (e) { return html; }
    };
    inner.__ptTags = true;
    permInner = inner;
    if (typeof permSig === 'function' && !permSig.__ptTags) {
      var sigBase = permSig;
      var sig = function (x) { return sigBase.apply(this, arguments) + '|mods:' + sigOf(x); };
      sig.__ptTags = true;
      permSig = sig;
    }
    try { renderBoard(); } catch (e) {}
  }
  window.__ptTags = { mods: mods, html: zoomHtml, tags: tagsHtml, install: install, version: 'pt-tags 1' };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
  window.addEventListener('load', install);
})();
