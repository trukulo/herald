/* ===== deck-compare · laboratorio para comparar dos mazos =====
   Añade «⇄ Comparar» a la barra de «Mis mazos» (`#t-packs .cmtools`).
   Abre una ventana con dos desplegables: elige el mazo A y el B, y la
   ventana enseña las diferencias — solo en A, solo en B, con distinta
   cantidad y en los dos — más el resumen de cada mazo (cartas,
   criaturas, tierras, VMC media y colores).

   No toca `renderPacks` ni los ids del tablero: el botón se inserta una
   vez y la lista de mazos se lee de `state.packs` al abrir la ventana. */
(function () {
  'use strict';

  var TXT = {
    btn:      { es: '⇄ Comparar', en: '⇄ Compare', fr: '⇄ Comparer' },
    title:    { es: 'Laboratorio de mazos', en: 'Deck laboratory', fr: 'Laboratoire de decks' },
    lede:     { es: 'Elige dos mazos y mira qué cambia: cartas de uno y otro, cantidades y resumen.', en: 'Pick two decks and see what changes: cards in each, counts and summary.', fr: 'Choisissez deux decks et voyez ce qui change : cartes de chacun, quantités et résumé.' },
    a:        { es: 'Mazo A', en: 'Deck A', fr: 'Deck A' },
    b:        { es: 'Mazo B', en: 'Deck B', fr: 'Deck B' },
    onlyA:    { es: 'Solo en A', en: 'Only in A', fr: 'Seulement dans A' },
    onlyB:    { es: 'Solo en B', en: 'Only in B', fr: 'Seulement dans B' },
    diff:     { es: 'Cantidad distinta', en: 'Different count', fr: 'Quantité différente' },
    same:     { es: 'En los dos', en: 'In both', fr: 'Dans les deux' },
    cards:    { es: 'cartas', en: 'cards', fr: 'cartes' },
    crea:     { es: 'criaturas', en: 'creatures', fr: 'créatures' },
    lands:    { es: 'tierras', en: 'lands', fr: 'terrains' },
    cmc:      { es: 'VMC media', en: 'avg. mana value', fr: 'VMC moyenne' },
    colors:   { es: 'colores', en: 'colours', fr: 'couleurs' },
    none:     { es: 'Sin cambios: los dos mazos son iguales.', en: 'No changes: both decks are the same.', fr: 'Aucun changement : les deux decks sont identiques.' },
    empty:    { es: 'Necesitas al menos un mazo guardado.', en: 'You need at least one saved deck.', fr: 'Il faut au moins un deck enregistré.' },
    close:    { es: 'Cerrar', en: 'Close', fr: 'Fermer' },
    pick:     { es: 'Elige un mazo', en: 'Pick a deck', fr: 'Choisissez un deck' }
  };
  var LANGS = ['es', 'en', 'fr'];

  function installI18N() {
    if (typeof I18N === 'undefined' || !I18N) return;
    LANGS.forEach(function (lang) {
      var pack = I18N[lang];
      if (!pack) return;
      Object.keys(TXT).forEach(function (k) {
        if (pack['dc.' + k] == null) pack['dc.' + k] = TXT[k][lang] || TXT[k].es;
      });
    });
  }
  function tr(k, vars) {
    var s = null;
    try { if (typeof t === 'function') { var got = t('dc.' + k, vars); if (got !== 'dc.' + k) s = got; } } catch (e) {}
    if (s == null) {
      var lang = (typeof LANG !== 'undefined' && LANG) || 'es';
      s = (TXT[k] && (TXT[k][lang] || TXT[k].es)) || k;
      if (vars) s = s.replace(/\{(\w+)\}/g, function (m, v) { return vars[v] == null ? m : vars[v]; });
    }
    return s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- mazos ---------- */
  function boardState() {
    try { if (window.state) return window.state; } catch (e) {}
    try { if (typeof state !== 'undefined' && state) return state; } catch (e) {}
    return null;
  }
  function decks() {
    var st = boardState();
    return (st && Array.isArray(st.packs)) ? st.packs : [];
  }
  function namesOf(p) {
    try { if (typeof cmdDeckCards === 'function') return cmdDeckCards(p, true) || []; } catch (e) {}
    var arr = ((p && p.cards) || []).slice();
    if (p && p.commander && arr.indexOf(p.commander) < 0) arr.unshift(p.commander);
    return arr;
  }
  function labelOf(p, i) {
    try { if (typeof packName === 'function') { var n = packName(p); if (n) return n; } } catch (e) {}
    return (p && p.name) || ('Mazo ' + (i + 1));
  }
  function cardFor(name, deck) {
    try { if (typeof deckCard === 'function' && deck) { var c = deckCard(name, deck); if (c) return c; } } catch (e) {}
    try { if (typeof cardOfSafe === 'function') return cardOfSafe(name); } catch (e) {}
    return null;
  }
  function shownName(card, raw) {
    try { if (typeof cardName === 'function' && card) return cardName(card); } catch (e) {}
    return (card && card.name) || raw || '';
  }
  function countsOf(deck) {
    var out = {}, total = 0;
    namesOf(deck).forEach(function (n) {
      if (!n) return;
      out[n] = (out[n] || 0) + 1;
      total++;
    });
    return { c: out, total: total };
  }

  /* ---------- resumen ---------- */
  function statsOf(deck) {
    var names = namesOf(deck), crea = 0, lands = 0, cmcSum = 0, cmcN = 0, colors = {};
    names.forEach(function (n) {
      var card = cardFor(n, deck) || {};
      var ty = String(card.type || '');
      var isLand = card.land || /land/i.test(ty);
      if (isLand) lands++;
      else if (card.creature || /creature/i.test(ty)) crea++;
      if (!isLand && card.cmc != null && !isNaN(card.cmc)) { cmcSum += +card.cmc; cmcN++; }
      var ci = Array.isArray(card.ci) ? card.ci : [];
      ci.forEach(function (k) { colors[k] = 1; });
    });
    try {
      if (typeof packColors === 'function') (packColors(deck) || []).forEach(function (k) { colors[k] = 1; });
    } catch (e) {}
    var order = ['W', 'U', 'B', 'R', 'G'];
    return {
      total: names.length, crea: crea, lands: lands,
      cmc: cmcN ? (cmcSum / cmcN) : 0,
      colors: order.filter(function (k) { return colors[k]; }).join('') || '—'
    };
  }
  function statRow(s) {
    return '<p class="dc-stat"><span>' + s.total + ' ' + esc(tr('cards')) + '</span><span>' + s.crea + ' ' + esc(tr('crea')) +
      '</span><span>' + s.lands + ' ' + esc(tr('lands')) + '</span><span>' + s.cmc.toFixed(1) + ' ' + esc(tr('cmc')) +
      '</span><span>' + esc(tr('colors')) + ': <b>' + esc(s.colors) + '</b></span></p>';
  }

  /* ---------- diferencias ---------- */
  function groupsOf(a, b) {
    var A = countsOf(a).c, B = countsOf(b).c, g = { onlyA: [], onlyB: [], diff: [], same: [] };
    Object.keys(A).sort().forEach(function (n) {
      if (!B[n]) g.onlyA.push({ n: n, a: A[n] });
      else if (B[n] !== A[n]) g.diff.push({ n: n, a: A[n], b: B[n] });
      else g.same.push({ n: n, a: A[n] });
    });
    Object.keys(B).sort().forEach(function (n) { if (!A[n]) g.onlyB.push({ n: n, b: B[n] }); });
    return g;
  }
  function listHTML(title, rows, kind, deckA, deckB) {
    if (!rows.length) return '';
    var html = '<div class="dc-g"><h4>' + esc(title) + '<span>' + rows.length + '</span></h4>';
    rows.forEach(function (r) {
      var card = kind === 'onlyB' ? cardFor(r.n, deckB) : cardFor(r.n, deckA);
      var nm = shownName(card, r.n);
      var qty = kind === 'diff' ? r.a + ' → ' + r.b : (kind === 'onlyB' ? r.b : r.a);
      html += '<div class="dc-row"><span class="nm">' + esc(nm) + '</span><span class="q">' + qty + '</span></div>';
    });
    return html + '</div>';
  }

  /* ---------- ventana ---------- */
  function overlay() {
    var ov = document.getElementById('dcOver');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'dcOver';
    ov.className = 'dc-over';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="dc-win">' +
        '<div class="dc-head">' +
          '<div><h2>' + esc(tr('title')) + '</h2><p>' + esc(tr('lede')) + '</p></div>' +
          '<button type="button" class="dc-x" id="dcClose" aria-label="' + esc(tr('close')) + '">✕</button>' +
        '</div>' +
        '<div class="dc-pick">' +
          '<label>' + esc(tr('a')) + '<select id="dcA"></select></label>' +
          '<label>' + esc(tr('b')) + '<select id="dcB"></select></label>' +
        '</div>' +
        '<div class="dc-stats" id="dcStats"></div>' +
        '<div class="dc-body" id="dcBody"></div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('#dcClose').onclick = close;
    ov.querySelector('#dcA').onchange = render;
    ov.querySelector('#dcB').onchange = render;
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && ov.classList.contains('on')) close();
    });
    return ov;
  }

  function fillSelect(sel, list, idx) {
    sel.innerHTML = list.map(function (p, i) {
      return '<option value="' + i + '">' + esc(labelOf(p, i)) + '</option>';
    }).join('') || '<option value="">' + esc(tr('pick')) + '</option>';
    sel.value = String(idx);
  }

  function render() {
    var ov = document.getElementById('dcOver');
    if (!ov) return;
    var list = decks(), body = ov.querySelector('#dcBody'), stats = ov.querySelector('#dcStats');
    if (!list.length) { body.innerHTML = '<p class="dc-empty">' + esc(tr('empty')) + '</p>'; stats.innerHTML = ''; return; }
    var ia = Math.min(+ov.querySelector('#dcA').value || 0, list.length - 1);
    var ib = Math.min(+ov.querySelector('#dcB').value || 0, list.length - 1);
    var A = list[ia], B = list[ib];
    stats.innerHTML = '<div class="dc-col"><h3>' + esc(labelOf(A, ia)) + '</h3>' + statRow(statsOf(A)) + '</div>' +
      '<div class="dc-col"><h3>' + esc(labelOf(B, ib)) + '</h3>' + statRow(statsOf(B)) + '</div>';
    var g = groupsOf(A, B);
    var html = listHTML(tr('onlyA'), g.onlyA, 'onlyA', A, B) +
      listHTML(tr('onlyB'), g.onlyB, 'onlyB', A, B) +
      listHTML(tr('diff'), g.diff, 'diff', A, B) +
      listHTML(tr('same'), g.same, 'same', A, B);
    body.innerHTML = html || '<p class="dc-empty">' + esc(tr('none')) + '</p>';
  }

  var savedOverflow = '';
  function open() {
    var list = decks();
    var ov = overlay();
    var a = ov.querySelector('#dcA'), b = ov.querySelector('#dcB');
    var ia = Math.min(+a.value || 0, Math.max(0, list.length - 1));
    var ib = Math.min(+b.value || 1, Math.max(0, list.length - 1));
    if (list.length > 1 && ia === ib) ib = ia === 0 ? 1 : 0;
    fillSelect(a, list, ia);
    fillSelect(b, list, ib);
    render();
    if (!ov.classList.contains('on')) {
      savedOverflow = document.body.style.overflow || '';
      document.body.style.overflow = 'hidden';
    }
    ov.classList.add('on');
    a.focus();
  }
  function close() {
    var ov = document.getElementById('dcOver');
    if (!ov) return;
    ov.classList.remove('on');
    document.body.style.overflow = savedOverflow;
  }

  /* ---------- botón ---------- */
  function addButton() {
    var tools = document.querySelector('#t-packs .cmtools');
    if (!tools || tools.querySelector('#dcOpen')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sec';
    b.id = 'dcOpen';
    b.textContent = tr('btn');
    b.title = tr('title');
    b.addEventListener('click', open);
    var before = tools.querySelector('#packShown');
    tools.insertBefore(b, before || null);
    tools.dataset.dc = '1';
  }

  function start() {
    installI18N();
    addButton();
    var tools = document.querySelector('#t-packs .cmtools');
    if (tools && typeof MutationObserver === 'function') {
      new MutationObserver(addButton).observe(tools, { childList: true });
    }
    var prevLang = window.onLangChange;
    window.onLangChange = function () {
      if (typeof prevLang === 'function') { try { prevLang.apply(this, arguments); } catch (e) {} }
      var b = document.getElementById('dcOpen');
      if (b) { b.textContent = tr('btn'); b.title = tr('title'); }
      var ov = document.getElementById('dcOver');
      if (ov) {
        var h = ov.querySelector('.dc-head h2'), p = ov.querySelector('.dc-head p');
        if (h) h.textContent = tr('title');
        if (p) p.textContent = tr('lede');
        render();
      }
    };
    window.__deckCompare = { open: open, close: close, render: render };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
