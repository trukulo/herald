/* ===== deck-preview · «Cartas»: vista del mazo con lista y zoom =====
   Añade un botón a cada tarjeta de «Mis mazos» (`#packGrid .pack .acts`) sin
   tocar su `renderPacks`: un MutationObserver lo repone cuando la biblioteca se
   repinta. La ventana es una lista de texto agrupada por tipo (como la vista de
   un mazo de Moxfield) con la carta grande a la izquierda: al pasar el ratón por
   una fila se ve ahí, y el botón ⌕ (o Enter sobre la fila) la abre a pantalla
   completa. Reutiliza lo que ya hay en el tablero —`cardOfSafe`, `deckCard`,
   `cardImg`, `cardName`, `manaHtml`, `pip`, `packColors`— y no cambia ids ni
   lógica del motor. */
(function () {
  'use strict';

  var root = window;
  var TXT = {
    btn:      {es: 'Cartas', en: 'Cards', fr: 'Cartes'},
    view:     {es: 'Vista del mazo', en: 'Deck view', fr: 'Vue du deck'},
    cards:    {es: '{n} cartas', en: '{n} cards', fr: '{n} cartes'},
    cmd:      {es: 'Comandante', en: 'Commander', fr: 'Commandant'},
    creature: {es: 'Criaturas', en: 'Creatures', fr: 'Créatures'},
    pw:       {es: 'Planeswalkers', en: 'Planeswalkers', fr: 'Planeswalkers'},
    instant:  {es: 'Instantáneos', en: 'Instants', fr: 'Éphémères'},
    sorcery:  {es: 'Conjuros', en: 'Sorceries', fr: 'Rituels'},
    enchant:  {es: 'Encantamientos', en: 'Enchantments', fr: 'Enchantements'},
    artifact: {es: 'Artefactos', en: 'Artifacts', fr: 'Artefacts'},
    battle:   {es: 'Batallas', en: 'Battles', fr: 'Batailles'},
    land:     {es: 'Tierras', en: 'Lands', fr: 'Terrains'},
    other:    {es: 'Otras', en: 'Other', fr: 'Autres'},
    group:    {es: 'Grupo', en: 'Group', fr: 'Groupe'},
    sort:     {es: 'Orden', en: 'Sort', fr: 'Tri'},
    byType:   {es: 'Tipo', en: 'Type', fr: 'Type'},
    byCmc:    {es: 'Coste', en: 'Mana value', fr: 'Coût'},
    byNone:   {es: 'Sin grupo', en: 'No group', fr: 'Sans groupe'},
    sortName: {es: 'Nombre', en: 'Name', fr: 'Nom'},
    sortCmc:  {es: 'Coste', en: 'Mana value', fr: 'Coût'},
    sortQty:  {es: 'Cantidad', en: 'Quantity', fr: 'Quantité'},
    cmcMore:  {es: '{n}+', en: '{n}+', fr: '{n}+'},
    zoom:     {es: 'Ver la carta en grande', en: 'Zoom the card', fr: 'Agrandir la carte'},
    hint:     {es: 'Pasa el ratón por una fila para verla; ⌕ la abre en grande.',
               en: 'Hover a row to preview it; ⌕ opens it large.',
               fr: 'Survolez une ligne pour l’apercevoir ; ⌕ l’ouvre en grand.'},
    empty:    {es: 'Este mazo todavía no tiene cartas.', en: 'This deck has no cards yet.',
               fr: 'Ce deck n’a pas encore de cartes.'},
    close:    {es: 'Cerrar', en: 'Close', fr: 'Fermer'}
  };
  var ORDER = ['cmd', 'creature', 'pw', 'instant', 'sorcery', 'enchant', 'artifact', 'battle', 'land', 'other'];
  var openId = null;
  var grpMode = 'type';
  var srtMode = 'name';

  /* ---------- textos ---------- */
  function installI18N() {
    if (typeof I18N === 'undefined' || !I18N) return;
    ['es', 'en', 'fr'].forEach(function (lang) {
      var pack = I18N[lang];
      if (!pack) return;
      Object.keys(TXT).forEach(function (k) {
        var key = 'dpv.' + k;
        if (pack[key] == null) pack[key] = (TXT[k][lang] || TXT[k].es);
      });
    });
  }
  function tr(k, vars) {
    var key = 'dpv.' + k, s = null;
    try {
      if (typeof t === 'function') { var got = t(key, vars); if (got !== key) s = got; }
    } catch (e) {}
    if (s == null) {
      var lang = (typeof LANG !== 'undefined' && LANG) || 'es';
      s = (TXT[k] && (TXT[k][lang] || TXT[k].es)) || k;
      if (vars) s = s.replace(/\{(\w+)\}/g, function (m, v) { return vars[v] == null ? m : vars[v]; });
    }
    return s;
  }
  function escFallback(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c];
    });
  }
  function escH(s) {
    try { if (typeof esc === 'function') return esc(s); } catch (e) {}
    return escFallback(s);
  }

  /* ---------- cartas del mazo ---------- */
  function namesOf(p) {
    try { if (typeof cmdDeckCards === 'function') return cmdDeckCards(p, true); } catch (e) {}
    var arr = (p && p.cards || []).slice();
    if (p && p.commander && arr.indexOf(p.commander) < 0) arr.unshift(p.commander);
    return arr;
  }
  function cardFor(name, deck) {
    try { if (typeof deckCard === 'function' && deck) { var c = deckCard(name, deck); if (c) return c; } } catch (e) {}
    try { if (typeof cardOfSafe === 'function') return cardOfSafe(name); } catch (e) {}
    return null;
  }
  function nameOf(card, raw) {
    try { if (typeof cardName === 'function' && card) return cardName(card); } catch (e) {}
    return (card && card.name) || raw || '';
  }
  function imgOf(card) {
    try { if (typeof cardImg === 'function' && card) return cardImg(card) || ''; } catch (e) {}
    return (card && card.img) || '';
  }
  function typeOf(card) {
    try { if (typeof cardType === 'function' && card) return cardType(card) || ''; } catch (e) {}
    return (card && card.type) || '';
  }
  function groupOf(card) {
    if (!card || card.stub) return 'other';
    var ty = String(card.type || '');
    if (/Battle/.test(ty)) return 'battle';
    if (/Planeswalker/.test(ty)) return 'pw';
    if (/Creature/.test(ty) || card.creature) return 'creature';
    if (/Instant/.test(ty)) return 'instant';
    if (/Sorcery/.test(ty)) return 'sorcery';
    if (/Enchantment/.test(ty)) return 'enchant';
    if (/Artifact/.test(ty)) return 'artifact';
    if (/Land/.test(ty) || card.land || card.basic) return 'land';
    return 'other';
  }
  function pipsHTML(p) {
    try {
      if (typeof packColors === 'function' && typeof pip === 'function') {
        var cols = packColors(p) || [];
        if (cols.length) return cols.map(function (k) { return pip(k); }).join('');
      }
    } catch (e) {}
    return '';
  }
  function costHTML(card) {
    try { if (typeof manaHtml === 'function' && card) return manaHtml(card.mana || card.cost || ''); } catch (e) {}
    return '';
  }

  /* ---------- datos de la lista ---------- */
  function cmcOf(card) {
    var n = card && card.cmc;
    if (n == null || isNaN(n)) n = 0;
    return Math.max(0, Math.round(+n));
  }
  function rowsOf(p) {
    var names = namesOf(p), counts = {}, rows = [];
    names.forEach(function (n) { if (n) counts[n] = (counts[n] || 0) + 1; });
    var cmdr = p.commander || '';
    if (cmdr && !counts[cmdr]) counts[cmdr] = 1;
    var total = 0;
    Object.keys(counts).forEach(function (n) {
      var card = cardFor(n, p);
      rows.push({
        raw: n, n: counts[n], card: card,
        cmc: cmcOf(card),
        key: (cmdr && n === cmdr) ? 'cmd' : groupOf(card)
      });
      total += counts[n];
    });
    return {rows: rows, total: total};
  }
  function cmp(a, b) {
    if (srtMode === 'qty') {
      if (b.n !== a.n) return b.n - a.n;
      return nameOf(a.card, a.raw).localeCompare(nameOf(b.card, b.raw), 'es', {sensitivity: 'base'});
    }
    if (srtMode === 'cmc') {
      if (a.cmc !== b.cmc) return a.cmc - b.cmc;
    }
    return nameOf(a.card, a.raw).localeCompare(nameOf(b.card, b.raw), 'es', {sensitivity: 'base'});
  }
  function buckets(rows) {
    var out = [];
    if (grpMode === 'none') {
      out.push({title: '', rows: rows.slice().sort(cmp)});
      return out;
    }
    if (grpMode === 'cmc') {
      var by = {};
      rows.forEach(function (r) {
        var k = r.key === 'cmd' ? 0 : Math.min(7, r.cmc);
        (by[k] = by[k] || []).push(r);
      });
      Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) {
        out.push({title: k >= 7 ? tr('cmcMore', {n: 7}) : String(k), rows: by[k].sort(cmp)});
      });
      return out;
    }
    ORDER.forEach(function (key) {
      var arr = rows.filter(function (r) { return r.key === key; });
      if (arr.length) out.push({title: tr(key), key: key, rows: arr.sort(cmp)});
    });
    return out;
  }
  function rowHTML(r, i) {
    var nm = nameOf(r.card, r.raw);
    return '<div class="dpv-row" role="button" tabindex="0" data-i="' + i + '"' +
      ' aria-label="' + escH(nm) + '">' +
      '<span class="q">' + r.n + '</span>' +
      '<span class="nm">' + escH(nm) + '</span>' +
      '<span class="mc">' + costHTML(r.card) + '</span>' +
      '<span class="z" data-zoom="' + i + '" title="' + escH(tr('zoom')) + '">⌕</span>' +
      '</div>';
  }

  /* ---------- ventana ---------- */
  function overlay() {
    var ov = document.getElementById('dpvOver');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'dpvOver';
    ov.className = 'dpv-over';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="dpv-win">' +
      '<div class="dpv-head">' +
        '<div class="dpv-t"><h2 id="dpvTitle"></h2><p class="dpv-meta" id="dpvMeta"></p></div>' +
        '<div class="dpv-tools">' +
          '<label class="dpv-sel"><span>' + escH(tr('group')) + '</span><select id="dpvGroup">' +
            '<option value="type">' + escH(tr('byType')) + '</option>' +
            '<option value="cmc">' + escH(tr('byCmc')) + '</option>' +
            '<option value="none">' + escH(tr('byNone')) + '</option></select></label>' +
          '<label class="dpv-sel"><span>' + escH(tr('sort')) + '</span><select id="dpvSort">' +
            '<option value="name">' + escH(tr('sortName')) + '</option>' +
            '<option value="cmc">' + escH(tr('sortCmc')) + '</option>' +
            '<option value="qty">' + escH(tr('sortQty')) + '</option></select></label>' +
        '</div>' +
        '<button class="dpv-x" id="dpvClose" type="button">✕</button>' +
      '</div>' +
      '<div class="dpv-body">' +
        '<aside class="dpv-side">' +
          '<figure class="dpv-big" id="dpvBig"><img id="dpvBigImg" alt="">' +
            '<figcaption id="dpvBigName"></figcaption></figure>' +
          '<p class="dpv-total" id="dpvCount"></p>' +
          '<p class="dpv-hint">' + escH(tr('hint')) + '</p>' +
        '</aside>' +
        '<div class="dpv-list" id="dpvBody"></div>' +
      '</div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('#dpvClose').onclick = close;
    ov.querySelector('#dpvClose').setAttribute('aria-label', tr('close'));
    ov.querySelector('#dpvGroup').onchange = function () {
      grpMode = this.value; renderList();
    };
    ov.querySelector('#dpvSort').onchange = function () {
      srtMode = this.value; renderList();
    };
    /* filas: preview al pasar (o al enfocar) y zoom con ⌕ o Enter */
    var body = ov.querySelector('#dpvBody');
    body.addEventListener('mouseover', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.dpv-row') : null;
      if (row) previewRow(+row.getAttribute('data-i'));
    });
    body.addEventListener('focusin', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.dpv-row') : null;
      if (row) previewRow(+row.getAttribute('data-i'));
    });
    body.addEventListener('click', function (e) {
      var z = e.target && e.target.closest ? e.target.closest('[data-zoom]') : null;
      var row = e.target && e.target.closest ? e.target.closest('.dpv-row') : null;
      if (z) { zoomRow(+z.getAttribute('data-zoom')); return; }
      if (row) previewRow(+row.getAttribute('data-i'));
    });
    body.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var row = e.target && e.target.closest ? e.target.closest('.dpv-row') : null;
      if (!row) return;
      e.preventDefault();
      zoomRow(+row.getAttribute('data-i'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (closeZoom()) return;
      if (ov.classList.contains('on')) close();
    });
    return ov;
  }

  /* `state` se declara con `const` en cada tablero: no es `window.state`. Hay que
     resolverlo con `typeof` o se sale por el camino vacío (como pasa con `G`). */
  function boardState() {
    try { if (root.state) return root.state; } catch (e) {}
    try { if (typeof state !== 'undefined' && state) return state; } catch (e) {}
    return null;
  }
  function packOf(id) {
    var st = boardState();
    var list = (st && st.packs) || [];
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function packLabel(p) {
    try { if (typeof packName === 'function') return packName(p) || ''; } catch (e) {}
    return (p && p.name) || '';
  }

  var cur = null;        /* mazo abierto */
  var curRows = [];      /* filas en el orden pintado (el índice es el de la vista) */

  function previewRow(i) {
    var r = curRows[i];
    if (!r || !cur) return;
    var img = document.getElementById('dpvBigImg');
    var cap = document.getElementById('dpvBigName');
    var figure = document.getElementById('dpvBig');
    var url = imgOf(r.card);
    if (img) {
      if (url) { img.src = url; img.style.display = ''; } else { img.removeAttribute('src'); img.style.display = 'none'; }
    }
    if (cap) {
      var bits = [];
      if (r.n > 1) bits.push('×' + r.n);
      bits.push(nameOf(r.card, r.raw));
      var ty = typeOf(r.card);
      if (ty) bits.push('· ' + ty);
      var cost = r.card ? String(r.card.mana || '') : '';
      if (cost) bits.push('· ' + cost);
      cap.innerHTML = escH(bits.join(' '));
    }
    if (figure) figure.classList.toggle('noimg', !url);
  }

  function listHTML(data) {
    var bs = buckets(data.rows);
    var i = 0, html = '';
    curRows = [];
    bs.forEach(function (b) {
      var sum = b.rows.reduce(function (t2, x) { return t2 + x.n; }, 0);
      /* div, no section: los tableros tienen `section{display:none}` global */
      html += '<div class="dpv-g">' + (b.title
        ? '<h4>' + escH(b.title) + '<span>' + sum + '</span></h4>' : '') +
        '<div class="dpv-rows">';
      b.rows.forEach(function (r) { curRows.push(r); html += rowHTML(r, i++); });
      html += '</div></div>';
    });
    return html;
  }

  function renderList() {
    if (!cur) return;
    var data = rowsOf(cur);
    var body = document.getElementById('dpvBody');
    if (!body) return;
    if (!data.rows.length) {
      body.innerHTML = '<p class="dpv-empty">' + escH(tr('empty')) + '</p>';
      curRows = [];
      previewRow(-1);
      return;
    }
    body.innerHTML = listHTML(data);
    var count = document.getElementById('dpvCount');
    if (count) count.innerHTML = escH(tr('cards', {n: data.total})) + ' · ' + pipsHTML(cur);
    /* la carta grande arranca con el comandante si lo hay, si no con la primera */
    var first = 0;
    for (var i = 0; i < curRows.length; i++) if (curRows[i].key === 'cmd') { first = i; break; }
    previewRow(first);
    var bodyEl = document.getElementById('dpvBody');
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  /* ---------- zoom a pantalla completa ---------- */
  function zoomRow(i) {
    var r = curRows[i];
    if (!r) return;
    var url = imgOf(r.card);
    if (!url) return;
    var z = document.getElementById('dpvZoom');
    if (!z) {
      z = document.createElement('div');
      z.id = 'dpvZoom';
      z.className = 'dpv-zoom';
      z.innerHTML = '<img alt=""><button type="button" class="dpv-zx">✕</button>';
      document.body.appendChild(z);
      z.addEventListener('click', function (e) {
        if (e.target === z || e.target.classList.contains('dpv-zx')) closeZoom();
      });
    }
    var img = z.querySelector('img');
    img.src = url;
    img.alt = nameOf(r.card, r.raw);
    z.querySelector('.dpv-zx').setAttribute('aria-label', tr('close'));
    z.classList.add('on');
  }
  function closeZoom() {
    var z = document.getElementById('dpvZoom');
    if (!z || !z.classList.contains('on')) return false;
    z.classList.remove('on');
    return true;
  }

  var savedOverflow = '';
  function open(id) {
    var p = packOf(id);
    if (!p) return;
    var ov = overlay();
    cur = p;
    try { if (typeof queueLoc === 'function') queueLoc(namesOf(p).slice(0, 12)); } catch (e) {}
    ov.querySelector('#dpvTitle').textContent = packLabel(p);
    var data = rowsOf(p);
    ov.querySelector('#dpvMeta').innerHTML = escH(tr('cards', {n: data.total})) + ' · ' + escH(tr('view'));
    var gsel = ov.querySelector('#dpvGroup'), ssel = ov.querySelector('#dpvSort');
    if (gsel) gsel.value = grpMode;
    if (ssel) ssel.value = srtMode;
    renderList();
    openId = String(p.id);
    if (!ov.classList.contains('on')) {
      savedOverflow = document.body.style.overflow || '';
      document.body.style.overflow = 'hidden';
    }
    ov.classList.add('on');
    var x = ov.querySelector('#dpvClose');
    if (x) x.focus();
  }
  function close() {
    var ov = document.getElementById('dpvOver');
    openId = null;
    cur = null;
    closeZoom();
    if (!ov) return;
    ov.classList.remove('on');
    document.body.style.overflow = savedOverflow;
  }
  function repaint() {
    if (openId) open(openId);
  }

  /* ---------- botón en cada tarjeta de «Mis mazos» ---------- */
  /* Ojo: este `decorate` lo llama un MutationObserver sobre `#packGrid`, asi
     que solo puede escribir en el DOM cuando el valor cambia. Asignar
     `textContent`/`title` siempre crea un nodo de texto nuevo y, con el
     observador mirando el subarbol, se re-disparaba a si mismo sin fin: abrir
     o generar mazos dejaba la pestana clavada. */
  function decorate() {
    var grid = document.getElementById('packGrid');
    if (!grid) return;
    var tiles = grid.querySelectorAll('.pack');
    var label = tr('btn'), tip = tr('view');
    for (var i = 0; i < tiles.length; i++) {
      var acts = tiles[i].querySelector('.acts');
      if (!acts) continue;
      var id = tiles[i].getAttribute('data-pack') || '';
      var btn = acts.querySelector('button[data-act="dpv"]');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-act', 'dpv');
        btn.setAttribute('data-id', id);
        btn.setAttribute('aria-label', tip);
        btn.textContent = label;
        btn.title = tip;
        var del = acts.querySelector('button[data-act="del"]');
        acts.insertBefore(btn, del || null);
        continue;                    /* recien creado: ya esta al dia */
      }
      if (btn.getAttribute('data-id') !== id) btn.setAttribute('data-id', id);
      if (btn.textContent !== label) btn.textContent = label;
      if (btn.title !== tip) { btn.title = tip; btn.setAttribute('aria-label', tip); }
    }
  }

  function start() {
    installI18N();
    decorate();
    var grid = document.getElementById('packGrid');
    if (grid && typeof MutationObserver === 'function') {
      /* solo hijos directos: `renderPacks` reescribe la rejilla entera, que es
         lo unico que hay que repintar. Con `subtree` las propias insignias y
         botones del tablero vuelven a llamar aqui en cada pasada. */
      new MutationObserver(decorate).observe(grid, {childList: true});
    }
    /* el tablero ya escucha los clics de `#packGrid`; aquí solo los del botón nuevo */
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#packGrid button[data-act="dpv"]') : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      open(b.getAttribute('data-id'));
    }, true);
    /* idioma: se reetiqueta el botón y, si la ventana está abierta, se repinta */
    var prevLang = root.onLangChange;
    root.onLangChange = function () {
      if (typeof prevLang === 'function') { try { prevLang.apply(this, arguments); } catch (e) {} }
      decorate();
      repaint();
    };
    root.__deckPreview = {open: open, close: close, decorate: decorate, zoom: zoomRow};
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
